/**
 * Where files were before a change, as the main process reports it in its reply (`handleSessionChange` in
 * `main/ipc/undoable.ts`, `SessionView.placementsBeforeChange`): the reply to a step names the files it moved, with
 * where they were before; a reply that answers no such step (reading, undo, redo, a change that moved nothing) names
 * none.
 */
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { restoreFromWire } from "@feldspur/core/errors";
import { afterAll, beforeEach, describe, expect, it, vi } from "vite-plus/test";
import { IPC, type HistoryResult, type IpcReply, type SessionView } from "../../../src/shared/api/index.ts";
import { mockWebContents } from "../../mock-webcontents.ts";

const folder = mkdtempSync(join(tmpdir(), "feldspur-placements-"));
const electron = vi.hoisted(() => ({ handlers: new Map<string, (...args: unknown[]) => unknown>() }));

let projectCount = 0;
let sessionId = "";
let cameraId = "";
let videoId = "";
let audioId = "";

vi.mock("electron", () => ({
  app: {
    getPath: () => folder,
    getVersion: () => "0.0.0",
    isPackaged: false,
    getAppPath: () => folder,
    addRecentDocument: () => {},
  },
  ipcMain: {
    on: () => {},
    handle: (channel: string, fn: (...args: unknown[]) => unknown) => electron.handlers.set(channel, fn),
  },
  dialog: {},
  clipboard: {},
  ClipboardItem: class {},
  shell: {},
  powerSaveBlocker: { start: () => 0, stop: () => {}, isStarted: () => false },
}));
const { registerIpc } = await import("../../../src/main/ipc/index.ts");
const { closeStore, openStore } = await import("../../../src/main/project-lifecycle/project-lifecycle.ts");
const { requireStore } = await import("../../../src/main/open-project.ts");
registerIpc();

/** What the camera's clock said at the start of its video. */
const VIDEO_START_PLAIN_DATE_TIME_MS = getPlainDateTimeMsAt(10, 18, 47);

/** A session with a recorder as the reference clock and a camera whose clock is not synced, one file each. */
beforeEach(() => {
  closeStore();
  openStore(join(folder, `Projekt-${++projectCount}.feldspur`), { create: true });
  const store = requireStore();
  sessionId = store.addSession({ title: "Testmarkt", date: "2026-09-14", place: "", extra: {} }).id;
  const recorder = store.addDevice({ sessionId, label: "Rekorder", isReference: true, offsetBasis: "reference" });
  cameraId = store.addDevice({ sessionId, label: "Kamera" }).id;
  const base = { sessionId, originalPath: "/x", sizeBytes: 1, metadata: {} };
  audioId = store.addSource({
    ...base,
    deviceId: recorder.id,
    sourceKind: "audio",
    fileName: "REC.m4a",
    sha256: fakeSha256(1),
    durationMs: 600_000,
  }).id;
  videoId = store.addSource({
    ...base,
    deviceId: cameraId,
    sourceKind: "video",
    fileName: "C1.MP4",
    sha256: fakeSha256(2),
    durationMs: 60_000,
  }).id;
  for (const [sourceId, plainDateTimeMs] of [
    [audioId, getPlainDateTimeMsAt(10, 15)],
    [videoId, VIDEO_START_PLAIN_DATE_TIME_MS],
  ] as const) {
    store.addEvidence({
      sourceId,
      evidenceKind: "metadata",
      clock: "device",
      plainDateTimeMs,
      uncertaintyMs: 1000,
      detail: "",
    });
  }
});
afterAll(() => {
  closeStore();
  rmSync(folder, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 });
});

describe("the reply to a change of the session", () => {
  it("names the files the change moved, with where they lay before", async () => {
    // When: the camera's clock is set to go twelve seconds ahead
    const sessionView = await setCameraOffset(12_000);

    // Then: only the video moved, and the reply says where it was
    expect(sessionView.placementsBeforeChange).toEqual([
      { sourceId: videoId, startPlainDateTimeMs: VIDEO_START_PLAIN_DATE_TIME_MS },
    ]);
    const video = sessionView.sources.find((source) => source.id === videoId)!;
    expect(video.startPlainDateTimeMs).toBe(VIDEO_START_PLAIN_DATE_TIME_MS - 12_000);
  });

  it("names where the files lay just before, not before an older change", async () => {
    // Given: the camera's clock was set once
    await setCameraOffset(12_000);

    // When: it is set again
    const sessionView = await setCameraOffset(20_000);

    // Then
    expect(sessionView.placementsBeforeChange).toEqual([
      { sourceId: videoId, startPlainDateTimeMs: VIDEO_START_PLAIN_DATE_TIME_MS - 12_000 },
    ]);
  });

  it("names none when the change moved no file", async () => {
    // Given
    await setCameraOffset(12_000);

    // When: the same offset once more
    const sessionView = await setCameraOffset(12_000);

    // Then: no outline of the step before comes back
    expect(sessionView.placementsBeforeChange).toEqual([]);
  });

  it("names none when the change wrote nothing, even right after a step in another session", async () => {
    // Given: the last step set a device clock in another session
    const store = requireStore();
    const otherSessionId = store.addSession({ title: "Hafen", date: "2026-09-15", place: "", extra: {} }).id;
    const otherDeviceId = store.addDevice({ sessionId: otherSessionId, label: "Handy" }).id;
    store.history.record("Uhrabweichung geändert", () =>
      store.updateDevice(otherDeviceId, { clockOffsetMs: 5_000, offsetBasis: "manual" }),
    );

    // When: no suggestion is accepted, so nothing is written
    const sessionView = await call<SessionView>(IPC.confirmAnchors, sessionId, []);

    // Then: the older step is not read as this change
    expect(sessionView.placementsBeforeChange).toEqual([]);
    expect(store.history.getState()).toMatchObject({ undo: "Uhrabweichung geändert", redo: null });
  });

  it("names the clock in the step that deletes the time it was set by", async () => {
    // Given: a time seen in the video set the camera's clock
    const seenTime = { sourceId: videoId, evidenceKind: "manual", plainTimeString: "10:16:00", precision: "exact" };
    await call(IPC.addTimeEvidence, { ...seenTime, atMediaPosition: "", note: "", syncDevice: true });
    const typedEvidence = requireStore()
      .listEvidence(sessionId)
      .find((evidence) => evidence.evidenceKind === "manual")!;

    // When
    const sessionView = await call<SessionView>(IPC.removeEvidence, typedEvidence.id);

    // Then: the step carries which clock went along, for the message with “Rückgängig” and the change log
    const video = sessionView.sources.find((source) => source.id === videoId)!;
    const expectedStepLabel = `Zeitbeleg gelöscht: ${video.label}, 10:16:00, Uhr von Kamera`;
    expect(requireStore().history.getState().undo).toBe(expectedStepLabel);
    expect(requireStore().history.getChangeLog({ limit: 1 })[0]!.label).toBe(expectedStepLabel);
    expect(video.startPlainDateTimeMs).toBe(VIDEO_START_PLAIN_DATE_TIME_MS);
  });

  it("leaves data and history as the change left them", async () => {
    // When
    await setCameraOffset(12_000);

    // Then: one step, and undoing it brings the video back
    expect(requireStore().history.getState()).toMatchObject({ undo: "Uhrabweichung geändert", redo: null });
    await call<HistoryResult>(IPC.undo, sessionId);
    const sessionView = await call<SessionView>(IPC.getSession, sessionId);
    expect(sessionView.sources.find((source) => source.id === videoId)!.startPlainDateTimeMs).toBe(
      VIDEO_START_PLAIN_DATE_TIME_MS,
    );
  });
});

describe("a reply that answers no change", () => {
  it.each([
    ["reading the session", () => call<SessionView>(IPC.getSession, sessionId)],
    ["undo", async () => (await call<HistoryResult>(IPC.undo, sessionId)).sessionView!],
    ["redo", async () => (await call<HistoryResult>(IPC.redo, sessionId)).sessionView!],
  ])("names no file for %s", async (replyName, readSessionView) => {
    // Given: the camera's clock was set, and redo has something to do after undo
    await setCameraOffset(12_000);
    if (replyName === "redo") await call<HistoryResult>(IPC.undo, sessionId);

    // When
    const sessionView = await readSessionView();

    // Then: the files moved, but the reply names none, so the time axis draws no outlines
    expect(sessionView.placementsBeforeChange).toEqual([]);
  });
});

function fakeSha256(seedNumber: number) {
  return seedNumber.toString(16).padStart(64, "0");
}
function getPlainDateTimeMsAt(hours: number, minutes: number, seconds = 0) {
  return Date.UTC(2026, 8, 14, hours, minutes, seconds);
}

function setCameraOffset(offsetMs: number) {
  return call<SessionView>(IPC.setDeviceOffset, cameraId, offsetMs);
}

/** Like the bridge: take the answer out of the envelope, throw an error in it as `FeldspurError`. */
async function call<T>(channel: string, ...args: unknown[]): Promise<T> {
  const reply = (await electron.handlers.get(channel)!({ sender: mockWebContents() }, ...args)) as IpcReply<T>;
  if (reply.ok) return reply.value;
  throw restoreFromWire(reply.error);
}
