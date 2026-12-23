/**
 * The running export as the main process holds and announces it (`apps/desktop/src/main/export-run.ts`), its progress
 * (`export-progress.ts`, `export-workload.ts`) and the requests to the window (`export-renderer-bridge.ts`). Without
 * ffmpeg: the work of the export is made up.
 */
import { DEFAULT_FORMAT, type ExportFileProgress } from "@feldspur/media";
import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";
import { fakePowerSaveBlocker } from "./power-blocker.ts";
import { openOutputWindow, reloadPage } from "./fake-webcontents.ts";
import { IPC, type ExportProgress, type SessionOutputOutcome } from "../src/shared/api.ts";

const electron = vi.hoisted(() => ({ listeners: new Map<string, (...args: unknown[]) => void>() }));
const learned = vi.hoisted(() => ({ renderDurationMs: null as number | null }));
vi.mock("electron", () => ({
  app: { getPath: () => "" },
  ipcMain: {
    on: (channel: string, listener: (...args: unknown[]) => void) => electron.listeners.set(channel, listener),
    handle: () => {},
  },
  powerSaveBlocker: fakePowerSaveBlocker(),
}));
vi.mock("../src/main/export-duration.ts", () => ({
  estimateMontageRenderDurationMs: () => learned.renderDurationMs,
}));
const exportRun = await import("../src/main/export-run.ts");
const { createExportProgress, WHOLE_OUTPUT_RUN } = await import("../src/main/export-progress.ts");
const { estimateExportDurationMs, getExportTimeProgress } = await import("../src/main/export-workload.ts");
const { askRendererForOverlays, askRendererForStills, registerOverlayBridge } =
  await import("../src/main/export-renderer-bridge.ts");
const { setWindow } = await import("../src/main/state.ts");

const NEW_RUN = { kind: "session", sessionId: "s1", projectSessions: null } as const;
const CANCELLED: SessionOutputOutcome = { kind: "cancelled", exportFiles: [] };

beforeEach(() => void vi.useFakeTimers({ now: 1_000_000 }));
afterEach(() => {
  vi.useRealTimers();
  learned.renderDurationMs = null;
  exportRun.forgetOutputOutcomes();
});

describe("the running export", () => {
  it("can be asked for at any time, also what the window was not told yet", async () => {
    // Given
    const { webContents, outputRuns } = openOutputWindow(setWindow);
    expect(exportRun.getCurrentOutputRun()).toBeNull();
    await exportRun.trackOutputRun(NEW_RUN, webContents, async ({ changeOutputRun }) => {
      // When: two changes follow each other at once, the second of them can wait
      changeOutputRun({ doneFraction: 0.2 });
      changeOutputRun({ doneFraction: 0.3 }, { canWait: true });
      // Then: the window heard the start and the first change, but asking gives the newest state
      expect(outputRuns.map((outputRun) => outputRun?.doneFraction)).toEqual([0, 0.2]);
      expect(exportRun.getCurrentOutputRun()).toMatchObject({ ...NEW_RUN, doneFraction: 0.3 });
      // When: a while later
      vi.advanceTimersByTime(200);
      changeOutputRun({ doneFraction: 0.4 }, { canWait: true });
      // Then
      expect(outputRuns.at(-1)).toMatchObject({ doneFraction: 0.4 });
    });
    // Then: it is over, and the window knows
    expect(outputRuns.at(-1)).toBeNull();
    expect(exportRun.getCurrentOutputRun()).toBeNull();
  });

  it("never lets the bar go back", async () => {
    const { webContents } = openOutputWindow(setWindow);
    await exportRun.trackOutputRun(NEW_RUN, webContents, async ({ changeOutputRun }) => {
      changeOutputRun({ doneFraction: 0.5 });
      changeOutputRun({ doneFraction: 0.4 });
      expect(exportRun.getCurrentOutputRun()?.doneFraction).toBe(0.5);
    });
  });

  it("admits no second export and is free again after an error", async () => {
    const { webContents, outputRuns } = openOutputWindow(setWindow);
    // Given: an export that fails, during which another one is asked for
    const failingRun = exportRun.trackOutputRun(NEW_RUN, webContents, async () => {
      await expect(exportRun.trackOutputRun(NEW_RUN, webContents, async () => {})).rejects.toThrow(
        "main/export-run.exportRunning",
      );
      throw new Error("disk gone");
    });
    // When, Then
    await expect(failingRun).rejects.toThrow("disk gone");
    expect(outputRuns.at(-1)).toBeNull();
    expect(exportRun.isExportRunning()).toBe(false);
  });

  it("says that it is being cancelled until it is over", async () => {
    // Given: work that ends a moment after the signal
    const { webContents, outputRuns } = openOutputWindow(setWindow);
    const run = exportRun.trackOutputRun(NEW_RUN, webContents, async ({ signal }) => {
      await new Promise<void>((done) => signal.addEventListener("abort", () => setTimeout(done, 500)));
    });
    // When: cancelled twice
    exportRun.abortExport();
    exportRun.abortExport();
    // Then: said once, and still running
    expect(outputRuns.map((outputRun) => outputRun?.isCancelling)).toEqual([false, true]);
    expect(exportRun.isExportRunning()).toBe(true);
    await vi.advanceTimersByTimeAsync(500);
    await run;
    expect(exportRun.isExportRunning()).toBe(false);
  });

  it("goes on when its window is gone", async () => {
    // Given
    const { webContents } = openOutputWindow(setWindow);
    setWindow({ isDestroyed: () => true } as never);
    // When, Then
    expect(await exportRun.trackOutputRun(NEW_RUN, webContents, async () => "done")).toBe("done");
  });

  it("keeps how exports ended per session until that is dismissed or the project closes", () => {
    // Given
    exportRun.keepSessionOutputOutcome("s1", CANCELLED);
    exportRun.keepSessionOutputOutcome("s2", CANCELLED);
    // When, Then
    exportRun.forgetSessionOutputOutcome("s1");
    expect(exportRun.getSessionOutputOutcome("s1")).toBeNull();
    expect(exportRun.getSessionOutputOutcome("s2")).toEqual(CANCELLED);
    exportRun.forgetOutputOutcomes();
    expect(exportRun.getSessionOutputOutcome("s2")).toBeNull();
  });
});

describe("how far an export is", () => {
  const WORKLOAD = {
    checkedBytes: 0,
    copiedBytes: 0,
    montageVideo: { montageDurationMs: 600_000, montageFormat: DEFAULT_FORMAT },
  };
  const createFiles = (montageVideo: ExportFileProgress["state"]): ExportFileProgress[] => [
    { kind: "sessionTranscript", name: "Einsatz.docx", state: "done" },
    { kind: "montageVideo", name: "Einsatz.mp4", state: montageVideo },
  ];
  const HALF_RENDERED: ExportProgress = {
    step: "montageVideo",
    done: 50,
    total: 100,
    exportFiles: createFiles("active"),
    montagePosition: null,
  };

  it.each`
    situation                                         | renderDurationMs | elapsedMs  | doneFraction | remainingDurationMs
    ${"with a learned duration"}                      | ${200_000}       | ${10_000}  | ${130 / 230} | ${100_000}
    ${"without one, while the speed says nothing"}    | ${null}          | ${30_000}  | ${180 / 330} | ${null}
    ${"without one, by the speed after some minutes"} | ${null}          | ${120_000} | ${180 / 330} | ${120_000}
  `(
    "weighs the montage video by time: $situation",
    ({ renderDurationMs, elapsedMs, doneFraction, remainingDurationMs }) => {
      learned.renderDurationMs = renderDurationMs;
      const timeProgress = getExportTimeProgress(WORKLOAD, HALF_RENDERED, elapsedMs);
      expect(timeProgress.doneFraction).toBeCloseTo(doneFraction, 5);
      expect(timeProgress.remainingDurationMs).toBe(remainingDurationMs);
    },
  );

  it("estimates the whole export only once the montage video can be estimated", () => {
    expect(estimateExportDurationMs(WORKLOAD)).toBeNull();
    expect(estimateExportDurationMs({ ...WORKLOAD, montageVideo: null, copiedBytes: 300e6 })).toBe(32_000);
    learned.renderDurationMs = 200_000;
    expect(estimateExportDurationMs(WORKLOAD)).toBe(230_000);
  });

  it("puts a session into its stretch of an export of all sessions", () => {
    // Given: the second half of the run, with 40 s after it
    learned.renderDurationMs = 200_000;
    const changeOutputRun = vi.fn();
    const outputRunReporter = { signal: new AbortController().signal, changeOutputRun };
    const runStretch = { startFraction: 0.5, lengthFraction: 0.5, remainingAfterwardsDurationMs: 40_000 };
    const progress = createExportProgress(outputRunReporter, WORKLOAD, runStretch);
    // When: half the montage video is rendered
    progress.reportFiles(createFiles("active"));
    progress.reportStep("montageVideo", 50, 100);
    // Then
    const [change] = changeOutputRun.mock.lastCall!;
    expect(change.doneFraction).toBeCloseTo(0.5 + (0.5 * 130) / 230, 5);
    expect(change.remainingDurationMs).toBe(140_000);
  });

  it("names the position in the montage only while the montage video is rendered", () => {
    // Given
    const changeOutputRun = vi.fn();
    const outputRunReporter = { signal: new AbortController().signal, changeOutputRun };
    const progress = createExportProgress(outputRunReporter, WORKLOAD, WHOLE_OUTPUT_RUN);
    const montagePosition = { segmentIndex: 1 } as never;
    const getPosition = () => changeOutputRun.mock.lastCall![0].exportProgress.montagePosition;
    // When, Then
    progress.noteMontagePosition(montagePosition);
    progress.reportStep("originalsCopy", 1, 2);
    expect(getPosition()).toBeNull();
    progress.reportStep("montageVideo", 1, 2);
    expect(getPosition()).toEqual(montagePosition);
  });
});

describe("asking the window for pictures", () => {
  const PDF = { id: "q1", fileName: "Heft.pdf" };
  const JPEG = new Uint8Array([1, 2, 3]);
  registerOverlayBridge();

  it("asks for a still again when the page was reloaded meanwhile", async () => {
    // Given: a page that reloads at the first request, does not listen at the second yet and answers the third
    let requestCount = 0;
    const { webContents } = openOutputWindow(setWindow, undefined, (channel, ...[requestId]) => {
      if (channel !== IPC.stillRequest) return;
      requestCount++;
      if (requestCount === 1) queueMicrotask(() => reloadPage(webContents));
      if (requestCount === 3) queueMicrotask(() => electron.listeners.get(IPC.stillReply)!(null, requestId, JPEG));
    });
    // When
    const still = askRendererForStills(webContents, new AbortController().signal)(PDF, {} as never);
    await vi.advanceTimersByTimeAsync(15_000);
    // Then
    expect(await still).toEqual(Buffer.from(JPEG));
  });

  it("gives up on a still when nobody answers, and at once on a cancel", async () => {
    const { webContents } = openOutputWindow(setWindow);
    const controller = new AbortController();
    const askForStill = askRendererForStills(webContents, controller.signal);
    // When: no answer for two minutes
    const unanswered = expect(askForStill(PDF, {} as never)).rejects.toThrow("did not deliver a still");
    await vi.advanceTimersByTimeAsync(121_000);
    await unanswered;
    // When: cancelled after a reload
    const cancelled = expect(askForStill(PDF, {} as never)).rejects.toThrow("stop");
    reloadPage(webContents);
    await vi.advanceTimersByTimeAsync(0);
    controller.abort(new Error("stop"));
    await cancelled;
  });

  it("fails the montage video at once if the page was reloaded between two requests", async () => {
    // Given: the overlays of an export, before the first request
    const onRequest = vi.fn();
    const { webContents } = openOutputWindow(setWindow, undefined, onRequest);
    const askForOverlays = askRendererForOverlays(webContents, new AbortController().signal);
    // When
    reloadPage(webContents);
    // Then
    await expect(askForOverlays({} as never, [{} as never], DEFAULT_FORMAT)).rejects.toThrow("surfaceGone");
    expect(onRequest).not.toHaveBeenCalled();
  });
});
