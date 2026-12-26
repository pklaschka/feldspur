/**
 * The date of a session that follows its material (`FieldSession.isDateFollowingMaterial`, `main/material-date.ts`):
 * a session created without a date takes the day of its earliest placed recording, moves when earlier material comes
 * in, and goes back with undo; once a date is set by hand it stays.
 */
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { restoreFromWire } from "@feldspur/core/errors";
import { createPlainDateTimeMs, toMilliseconds, type PlainDateTimeMs } from "@feldspur/core/time";
import type { ImportCandidate } from "@feldspur/media";
import { afterAll, beforeEach, describe, expect, it, vi } from "vite-plus/test";
import { IPC, type HistoryResult, type IpcReply, type ProjectInfo, type SessionView } from "../src/shared/api.ts";
import { fakeWebContents } from "./fake-webcontents.ts";

const folder = mkdtempSync(join(tmpdir(), "feldspur-material-date-"));
const electron = vi.hoisted(() => ({ handlers: new Map<string, (...args: unknown[]) => unknown>() }));

let projectCount = 0;
let candidateCount = 0;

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
/** What reading the files finds when collecting: set by each test instead of reading real files. */
const scanning = vi.hoisted(() => ({ candidates: [] as ImportCandidate[] }));
vi.mock("@feldspur/media", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@feldspur/media")>()),
  scanPaths: async () => scanning.candidates,
}));
const { registerIpc } = await import("../src/main/ipc/index.ts");
const { closeStore, openStore, requireStore } = await import("../src/main/state.ts");
registerIpc();

beforeEach(() => {
  closeStore();
  openStore(join(folder, `Projekt-${++projectCount}.feldspur`), { create: true });
});
afterAll(() => {
  closeStore();
  rmSync(folder, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 });
});

describe("a session created without a date", () => {
  it("carries the day it was created on and follows its material", async () => {
    const sessionId = await createSessionWithoutDate();
    expect(getSession(sessionId)).toMatchObject({
      date: Temporal.Now.plainDateISO().toString(),
      isDateFollowingMaterial: true,
    });
  });

  it("takes the day of its first collected recording, and an earlier day when earlier material comes in", async () => {
    // Given
    const sessionId = await createSessionWithoutDate();

    // When: a recording from 14 September is collected
    await collect(sessionId, createRecordingCandidate("Rekorder", createPlainDateTimeMs(2026, 9, 14, 10, 15)));
    // Then
    expect(getSession(sessionId).date).toBe("2026-09-14");

    // When: a later one comes in, then an earlier one
    await collect(sessionId, createRecordingCandidate("Rekorder", createPlainDateTimeMs(2026, 9, 15, 9, 0)));
    expect(getSession(sessionId).date).toBe("2026-09-14");
    await collect(sessionId, createRecordingCandidate("Handy", createPlainDateTimeMs(2026, 9, 13, 23, 50)));
    // Then: the date is the day of the earliest recording
    expect(getSession(sessionId).date).toBe("2026-09-13");
    // And: the project lists it with that day
    expect(requireStore().listSessions()).toEqual([expect.objectContaining({ id: sessionId, date: "2026-09-13" })]);
  });

  it("moves its date within the step that moves its earliest recording, so undo and redo take the date along", async () => {
    // Given: a recorder from 14 September, 0:10, and a phone whose recording starts at 8:00 the same day
    const sessionId = await createSessionWithoutDate();
    await collect(
      sessionId,
      createRecordingCandidate("Rekorder", createPlainDateTimeMs(2026, 9, 14, 0, 10)),
      createRecordingCandidate("Handy", createPlainDateTimeMs(2026, 9, 14, 8, 0)),
    );
    const phone = requireStore()
      .listDevices(sessionId)
      .find((device) => device.label === "Handy")!;
    expect(phone.isReference).toBe(false);

    // When: the phone's clock is found to go nine hours ahead, so its recording lies on 13 September
    const sessionView = await call<SessionView>(IPC.setDeviceOffset, phone.id, toMilliseconds({ hours: 9 }));
    // Then: the date is that day, in the reply too
    expect(sessionView.session.date).toBe("2026-09-13");

    // When: undone, then the date is back
    await call<HistoryResult>(IPC.undo, sessionId);
    expect(getSession(sessionId).date).toBe("2026-09-14");
    // When: redone, then it moves again
    await call<HistoryResult>(IPC.redo, sessionId);
    expect(getSession(sessionId).date).toBe("2026-09-13");
  });
});

describe("a date set by hand", () => {
  it("stays when earlier material comes in", async () => {
    // Given: a session created without a date, whose date is then typed
    const sessionId = await createSessionWithoutDate();
    await call(IPC.updateSession, sessionId, { plainDateString: "2026-09-20" });
    expect(getSession(sessionId)).toMatchObject({ date: "2026-09-20", isDateFollowingMaterial: false });

    // When
    await collect(sessionId, createRecordingCandidate("Rekorder", createPlainDateTimeMs(2026, 9, 14, 10, 15)));

    // Then
    expect(getSession(sessionId).date).toBe("2026-09-20");
  });

  it("is given up again when “Änderungen verwerfen” restores a date that followed the material", async () => {
    // Given: the date followed a recording from 14 September and was then typed in “Einsatzdaten”
    const sessionId = await createSessionWithoutDate();
    await collect(sessionId, createRecordingCandidate("Rekorder", createPlainDateTimeMs(2026, 9, 14, 10, 15)));
    await call(IPC.updateSession, sessionId, { plainDateString: "2026-09-20" });

    // When: the changes are discarded
    await call(IPC.updateSession, sessionId, { plainDateString: "2026-09-14", isDateFollowingMaterial: true });

    // Then: the date follows the material again
    expect(getSession(sessionId)).toMatchObject({ date: "2026-09-14", isDateFollowingMaterial: true });
    await collect(sessionId, createRecordingCandidate("Handy", createPlainDateTimeMs(2026, 9, 12, 7, 0)));
    expect(getSession(sessionId).date).toBe("2026-09-12");
  });
});

/** A recording as reading finds it: one device per label, its start by the device's clock from the metadata. */
function createRecordingCandidate(deviceLabel: string, startPlainDateTimeMs: PlainDateTimeMs): ImportCandidate {
  const fileName = `${deviceLabel}-${++candidateCount}.m4a`;
  return {
    path: join(folder, fileName),
    fileName,
    sizeBytes: 1,
    sha256: candidateCount.toString(16).padStart(64, "0"),
    sourceKind: "audio",
    durationMs: toMilliseconds({ minutes: 10 }),
    metadata: {},
    deviceKey: deviceLabel,
    deviceLabel,
    evidence: [
      {
        evidenceKind: "metadata",
        clock: "device",
        atMediaMs: 0,
        plainDateTimeMs: startPlainDateTimeMs,
        epochMs: null,
        uncertaintyMs: 1000,
        detail: "",
        raw: "",
      },
    ],
    warnings: [],
    pdfPageCount: null,
  };
}

/** Collect these recordings into the session, as dropping them into the material room does. */
async function collect(sessionId: string, ...candidates: ImportCandidate[]): Promise<void> {
  scanning.candidates = candidates;
  await call(IPC.importPaths, sessionId, ["/dropped"]);
}

/** Like the bridge: take the answer out of the envelope, throw an error in it as `FeldspurError`. */
async function call<T>(channel: string, ...args: unknown[]): Promise<T> {
  const reply = (await electron.handlers.get(channel)!({ sender: fakeWebContents() }, ...args)) as IpcReply<T>;
  if (reply.ok) return reply.value;
  throw restoreFromWire(reply.error);
}

/** Create a session the way the header does: without a date. */
async function createSessionWithoutDate(): Promise<string> {
  const project = await call<ProjectInfo>(IPC.createSession, {
    title: "Neuer Einsatz",
    plainDateString: null,
    place: "",
  });
  return project.sessions.find((session) => session.title === "Neuer Einsatz")!.id;
}

function getSession(sessionId: string) {
  return requireStore().getSession(sessionId);
}
