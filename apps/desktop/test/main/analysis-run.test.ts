/**
 * The audio analysis as the main process runs it (`ipc/sync.ts` with `main/analysis-run.ts`, “Vorschläge aus den
 * Tonspuren suchen”): it says start, progress and end in full, also when the search fails or the project is switched,
 * lets only one search run at a time, and can be asked to stop. The comparing itself (`analyzeSession`) is played by
 * the test. Then accepting its suggestions, as steps with a message that names what was accepted.
 */
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, afterEach, beforeEach, describe, expect, it, vi, type MockInstance } from "vite-plus/test";
import { restoreFromWire } from "@feldspur/core/errors";
import type { analyzeSession } from "@feldspur/media";
import type { BrowserWindow } from "electron";
import { IPC, type AnalysisRun, type IpcReply } from "../../src/shared/api/index.ts";
import { mockWebContents } from "../mock-webcontents.ts";

const folder = mkdtempSync(join(tmpdir(), "feldspur-analysis-"));
const electron = vi.hoisted(() => ({ handlers: new Map<string, (...args: unknown[]) => unknown>() }));

/** What the window was told about the running search, in order. */
const announcedRuns: (AnalysisRun | null)[] = [];

const FINISHED = { analyzed: 2, total: 2, failed: [], proposals: [], anchorSearchIssue: null };

let projectCount = 0;
let sessionId = "";
/** The development log (`handle.ts`), where refused or failed searches are expected to appear. */
let log: MockInstance<typeof console.error>;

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
/** The comparing, as each test plays it. */
const media = vi.hoisted(() => ({ analyze: null as null | typeof analyzeSession }));
vi.mock("@feldspur/media", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@feldspur/media")>()),
  analyzeSession: ((...args) => media.analyze!(...args)) satisfies typeof analyzeSession,
}));
const { registerIpc } = await import("../../src/main/ipc/index.ts");
const { closeStore, openStore } = await import("../../src/main/project-lifecycle/project-lifecycle.ts");
const { requireStore } = await import("../../src/main/open-project.ts");
const { setWindow } = await import("../../src/main/window/main-window.ts");
registerIpc();

setWindow({
  webContents: mockWebContents((channel: string, announcedRun: AnalysisRun | null) => {
    if (channel === IPC.analysisRun) announcedRuns.push(announcedRun);
  }),
  setTitle: () => {},
} as unknown as BrowserWindow);

beforeEach(() => {
  log = vi.spyOn(console, "error").mockImplementation(() => {});
  openStore(join(folder, `Projekt-${++projectCount}.feldspur`), { create: true });
  sessionId = requireStore().addSession({ title: "Testmarkt", date: "2026-09-14", place: "", extra: {} }).id;
  announcedRuns.length = 0;
});
afterEach(() => log.mockRestore());
afterAll(() => {
  closeStore();
  rmSync(folder, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 });
});

describe("the audio analysis in the main process", () => {
  it("says start, every progress and the end in full, and answers with the session's view", async () => {
    // Given: a comparing that reports one audio track
    media.analyze = async (_store, _sessionId, options) => {
      options?.onProgress?.(0, 2, "ZOOM0001.WAV");
      return FINISHED;
    };

    // When
    const answer = await call(IPC.analyze, sessionId);

    // Then
    expect(announcedRuns).toEqual([
      { sessionId, done: 0, total: 0, fileName: "", cancelling: false },
      { sessionId, done: 0, total: 2, fileName: "ZOOM0001.WAV", cancelling: false },
      null,
    ]);
    expect(answer).toMatchObject({ analyzed: 2, failed: null, sessionView: { session: { id: sessionId } } });
    expect(await call(IPC.getAnalysisRun)).toBeNull();
  });

  it("refuses a second search while one runs, also for another session", async () => {
    // Given: a search that runs
    media.analyze = waitForStop;
    const firstSearch = call(IPC.analyze, sessionId);
    const otherSessionId = requireStore().addSession({ title: "Zweiter", date: "2026-09-15", place: "", extra: {} }).id;

    // When / Then
    await expect(call(IPC.analyze, otherSessionId)).rejects.toThrow("main/ipc/sync.analysisRunning");
    await expect(call(IPC.analyze, sessionId)).rejects.toThrow("main/ipc/sync.analysisRunning");
    expect(await call(IPC.getAnalysisRun)).toMatchObject({ sessionId });

    // When: the first one is stopped, then it is over
    await call(IPC.cancelAnalyze, sessionId);
    await firstSearch;
    expect(await call(IPC.getAnalysisRun)).toBeNull();
  });

  it("passes “Abbrechen” on to the comparing, says that it stops and answers that it was cancelled", async () => {
    // Given
    media.analyze = waitForStop;
    const search = call(IPC.analyze, sessionId);

    // When
    await call(IPC.cancelAnalyze, sessionId);

    // Then
    await expect(search).resolves.toMatchObject({ cancelled: true, sessionView: { session: { id: sessionId } } });
    expect(announcedRuns).toEqual([
      { sessionId, done: 0, total: 0, fileName: "", cancelling: false },
      { sessionId, done: 0, total: 0, fileName: "", cancelling: true },
      null,
    ]);
  });

  it("says that it is over when the comparing fails", async () => {
    // Given
    media.analyze = async () => {
      throw new Error("no ffmpeg");
    };

    // When / Then
    await expect(call(IPC.analyze, sessionId)).rejects.toThrow();
    expect(announcedRuns.at(-1)).toBeNull();
    expect(await call(IPC.getAnalysisRun)).toBeNull();
  });

  it("names a project switch instead of answering from the closed project", async () => {
    // Given
    media.analyze = waitForStop;
    const search = call(IPC.analyze, sessionId);

    // When: another project is opened meanwhile, which stops the search
    openStore(join(folder, `Anderes-${projectCount}.feldspur`), { create: true });

    // Then
    await expect(search).rejects.toThrow("main/open-project.projectSwitched");
    expect(announcedRuns.at(-1)).toBeNull();
    expect(await call(IPC.getAnalysisRun)).toBeNull();
  });
});

describe("accepting suggestions in the main process", () => {
  /** Suggestions for the camera's video (and, with `withPhone`, the phone's) against the recorder's audio. */
  const createProposals = ({ withPhone }: { withPhone: boolean }) => {
    const store = requireStore();
    const recorder = store.addDevice({ sessionId, label: "Rekorder", isReference: true, offsetBasis: "reference" });
    const camera = store.addDevice({ sessionId, label: "Kamera Stativ" });
    const phone = store.addDevice({ sessionId, label: "Handy Testperson A" });
    const base = { sessionId, originalPath: "/x", sizeBytes: 1, metadata: {}, durationMs: 60_000 };
    const createSource = (deviceId: string, sourceKind: "audio" | "video", fileName: string, sha256: string) =>
      store.addSource({ ...base, deviceId, sourceKind, fileName, sha256: sha256.padStart(64, "0") });
    const audio = createSource(recorder.id, "audio", "ZOOM0001.WAV", "1");
    const clips = [createSource(camera.id, "video", "C0001.MP4", "2")];
    if (withPhone) clips.push(createSource(phone.id, "video", "VID_0001.MP4", "3"));
    return store.replaceProposedAnchors(
      sessionId,
      clips.map((clip) => ({
        sessionId,
        kind: "audio-correlation" as const,
        a: { sourceId: audio.id, atMediaMs: 20_000 },
        b: { sourceId: clip.id, atMediaMs: 0 },
        confidence: 0.9,
      })),
    );
  };

  it("names the device in the step of accepting one suggestion, so that its message says which", async () => {
    // Given
    const [proposal] = createProposals({ withPhone: false });

    // When
    await call(IPC.confirmAnchor, proposal!.id);

    // Then
    expect(requireStore().history.getState().undo).toBe("Vorschlag übernommen: Kamera Stativ");
  });

  it("names the count in the step of accepting several at once", async () => {
    // Given
    const proposals = createProposals({ withPhone: true });

    // When
    await call(
      IPC.confirmAnchors,
      sessionId,
      proposals.map((proposal) => proposal.id),
    );

    // Then
    expect(requireStore().history.getState().undo).toBe("Vorschläge übernommen: 2");
  });
});

/** Like the bridge: take the answer out of the envelope, throw an error in it as `FeldspurError`. */
async function call(channel: string, ...args: unknown[]) {
  const reply = (await electron.handlers.get(channel)!({ sender: mockWebContents() }, ...args)) as IpcReply<unknown>;
  if (reply.ok) return reply.value;
  throw restoreFromWire(reply.error);
}

/** A comparing that waits until it is stopped, as `analyzeSession` does when its signal is aborted. */
function waitForStop(...[, , options]: Parameters<typeof analyzeSession>): ReturnType<typeof analyzeSession> {
  return new Promise((_resolve, reject) =>
    options?.abortSignal?.addEventListener("abort", () => reject(options.abortSignal?.reason)),
  );
}
