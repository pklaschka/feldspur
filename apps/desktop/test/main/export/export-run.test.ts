/**
 * The running export as the main process holds and announces it (`apps/desktop/src/main/export/export-run.ts`), its progress
 * (`export-progress.ts`, `export-workload.ts`) and the requests to the window (`export-renderer-bridge.ts`). Without
 * ffmpeg: the work of the export is made up.
 */
import { toMilliseconds } from "@feldspur/core/time";
import { DEFAULT_FORMAT, type ExportFileProgress } from "@feldspur/media";
import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";
import { mockPowerSaveBlocker } from "../../power-blocker.ts";
import { openExportWindow, reloadPage } from "../../mock-webcontents.ts";
import { IPC, type ExportProgress, type SessionExportOutcome } from "../../../src/shared/api/index.ts";

const electron = vi.hoisted(() => ({ listeners: new Map<string, (...args: unknown[]) => void>() }));
const learned = vi.hoisted(() => ({ renderDurationMs: null as number | null }));
const NEW_RUN = { exportRunKind: "session", sessionId: "s1", projectSessions: null } as const;
const CANCELLED: SessionExportOutcome = {
  outcomeKind: "cancelled",
  exportFiles: [],
  targetExportFolder: "/Ausgabe",
  outcomeId: "outcome-1",
  startDefaults: { exportFolder: "/Ausgabe", videoHeight: 720 },
};

vi.mock("electron", () => ({
  app: { getPath: () => "" },
  ipcMain: {
    on: (channel: string, listener: (...args: unknown[]) => void) => electron.listeners.set(channel, listener),
    handle: () => {},
  },
  powerSaveBlocker: mockPowerSaveBlocker(),
}));
vi.mock("../../../src/main/export/estimates/export-duration.ts", () => ({
  estimateMontageRenderDurationMs: () => learned.renderDurationMs,
}));
const exportRunModule = await import("../../../src/main/export/export-run.ts");
const { createExportProgress, WHOLE_EXPORT_RUN } = await import("../../../src/main/export/export-progress.ts");
const { estimateExportDurationMs, getExportTimeProgress } =
  await import("../../../src/main/export/estimates/export-workload.ts");
const { askRendererForOverlays, askRendererForImageRefJPEGs, registerOverlayBridge } =
  await import("../../../src/main/export/export-renderer-bridge.ts");
const { setWindow } = await import("../../../src/main/window/main-window.ts");

beforeEach(() => void vi.useFakeTimers({ now: 1_000_000 }));
afterEach(() => {
  vi.useRealTimers();
  learned.renderDurationMs = null;
  exportRunModule.forgetExportOutcomes();
});

describe("the running export", () => {
  it("can be asked for at any time, also what the window was not told yet", async () => {
    // Given
    const { webContents, exportRuns } = openExportWindow(setWindow);
    expect(exportRunModule.getCurrentExportRun()).toBeNull();
    await exportRunModule.trackExportRun(NEW_RUN, webContents, async ({ changeExportRun }) => {
      // When: two changes follow each other at once, the second of them can wait
      changeExportRun({ doneFraction: 0.2 });
      changeExportRun({ doneFraction: 0.3 }, { canWait: true });
      // Then: the window was told the start and the first change, but asking gives the newest state
      expect(exportRuns.map((exportRun) => exportRun?.doneFraction)).toEqual([0, 0.2]);
      expect(exportRunModule.getCurrentExportRun()).toMatchObject({ ...NEW_RUN, doneFraction: 0.3 });
      // When: a while later
      vi.advanceTimersByTime(200);
      changeExportRun({ doneFraction: 0.4 }, { canWait: true });
      // Then
      expect(exportRuns.at(-1)).toMatchObject({ doneFraction: 0.4 });
    });
    // Then: it is over, and the window knows
    expect(exportRuns.at(-1)).toBeNull();
    expect(exportRunModule.getCurrentExportRun()).toBeNull();
  });

  it("never lets the bar go back", async () => {
    const { webContents } = openExportWindow(setWindow);
    await exportRunModule.trackExportRun(NEW_RUN, webContents, async ({ changeExportRun }) => {
      changeExportRun({ doneFraction: 0.5 });
      changeExportRun({ doneFraction: 0.4 });
      expect(exportRunModule.getCurrentExportRun()?.doneFraction).toBe(0.5);
    });
  });

  it("says nothing more about a run that is over, whatever its work still reports", async () => {
    // Given: work that keeps the way to report beyond its end
    const { webContents, exportRuns } = openExportWindow(setWindow);
    let changeEndedRun: (change: { doneFraction: number }) => void = () => {};
    await exportRunModule.trackExportRun(NEW_RUN, webContents, async ({ changeExportRun }) => {
      changeEndedRun = changeExportRun;
    });
    expect(exportRuns.at(-1)).toBeNull();
    // When: a late report, also while the next export runs
    changeEndedRun({ doneFraction: 0.9 });
    await exportRunModule.trackExportRun({ ...NEW_RUN, sessionId: "s2" }, webContents, async () => {
      changeEndedRun({ doneFraction: 0.9 });
      // Then: the window is told only of the run that runs
      expect(exportRunModule.getCurrentExportRun()).toMatchObject({ sessionId: "s2", doneFraction: 0 });
    });
    expect(exportRuns.map((exportRun) => exportRun?.sessionId ?? null)).toEqual(["s1", null, "s2", null]);
  });

  it("admits no second export and is free again after an error", async () => {
    const { webContents, exportRuns } = openExportWindow(setWindow);
    // Given: an export that fails, during which another one is asked for
    const failingRun = exportRunModule.trackExportRun(NEW_RUN, webContents, async () => {
      await expect(exportRunModule.trackExportRun(NEW_RUN, webContents, async () => {})).rejects.toThrow(
        "main/export-run.exportRunning",
      );
      throw new Error("disk gone");
    });
    // When, Then
    await expect(failingRun).rejects.toThrow("disk gone");
    expect(exportRuns.at(-1)).toBeNull();
    expect(exportRunModule.isExportRunning()).toBe(false);
  });

  it("says that it is being cancelled until it is over", async () => {
    // Given: work that ends a moment after the signal
    const { webContents, exportRuns } = openExportWindow(setWindow);
    const run = exportRunModule.trackExportRun(NEW_RUN, webContents, async ({ abortSignal }) => {
      await new Promise<void>((done) => abortSignal.addEventListener("abort", () => setTimeout(done, 500)));
    });
    // When: cancelled twice
    exportRunModule.abortExport();
    exportRunModule.abortExport();
    // Then: said once, and still running
    expect(exportRuns.map((exportRun) => exportRun?.isCancelling)).toEqual([false, true]);
    expect(exportRunModule.isExportRunning()).toBe(true);
    await vi.advanceTimersByTimeAsync(500);
    await run;
    expect(exportRunModule.isExportRunning()).toBe(false);
  });

  it("lets the app wait for its end before it quits", async () => {
    // Given
    const { webContents } = openExportWindow(setWindow);
    await exportRunModule.waitForExportRunEnd();
    const run = exportRunModule.trackExportRun(NEW_RUN, webContents, async ({ abortSignal }) => {
      await new Promise<void>((done) => abortSignal.addEventListener("abort", () => setTimeout(done, 500)));
    });
    // When
    const onEnd = vi.fn();
    void exportRunModule.waitForExportRunEnd().then(onEnd);
    exportRunModule.abortExport();
    // Then: over only once the cancelled work is
    await vi.advanceTimersByTimeAsync(400);
    expect(onEnd).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(100);
    await run;
    expect(onEnd).toHaveBeenCalledOnce();
  });

  it("goes on when its window is gone", async () => {
    // Given
    const { webContents } = openExportWindow(setWindow);
    setWindow({ isDestroyed: () => true } as never);
    // When, Then
    expect(await exportRunModule.trackExportRun(NEW_RUN, webContents, async () => "done")).toBe("done");
  });

  it("keeps how exports ended per session until that is dismissed or the project closes", () => {
    // Given
    exportRunModule.setSessionExportOutcome("s1", CANCELLED);
    exportRunModule.setSessionExportOutcome("s2", CANCELLED);
    // When, Then
    exportRunModule.forgetSessionExportOutcome("s1");
    expect(exportRunModule.getSessionExportOutcome("s1")).toBeNull();
    expect(exportRunModule.getSessionExportOutcome("s2")).toEqual(CANCELLED);
    exportRunModule.forgetExportOutcomes();
    expect(exportRunModule.getSessionExportOutcome("s2")).toBeNull();
  });
});

describe("how far an export is", () => {
  const WORKLOAD = {
    checkedBytes: 0,
    copiedBytes: 0,
    imageCount: 0,
    montageVideo: { renderWorkMs: toMilliseconds({ minutes: 10 }), montageFormat: DEFAULT_FORMAT },
  };
  const createFiles = (montageVideo: ExportFileProgress["state"]): ExportFileProgress[] => [
    { exportFileKind: "sessionTranscript", name: "Einsatz.docx", state: "done", sizeBytes: 18_000 },
    { exportFileKind: "montageVideo", name: "Einsatz.mp4", state: montageVideo, sizeBytes: null },
  ];
  const HALF_RENDERED: ExportProgress = {
    exportStep: "montageVideo",
    done: 50,
    total: 100,
    exportFiles: createFiles("active"),
    montagePosition: null,
  };

  it.each`
    situation                    | renderDurationMs | elapsedMs  | doneFraction | remainingDurationMs
    ${"with a learned duration"} | ${200_000}       | ${120_000} | ${104 / 204} | ${120_000}
    ${"without one"}             | ${null}          | ${120_000} | ${154 / 304} | ${120_000}
  `(
    "weighs the montage video by time: $situation",
    ({ renderDurationMs, elapsedMs, doneFraction, remainingDurationMs }) => {
      learned.renderDurationMs = renderDurationMs;
      const timeProgress = getExportTimeProgress(WORKLOAD, HALF_RENDERED, elapsedMs);
      expect(timeProgress.doneFraction).toBeCloseTo(doneFraction, 5);
      expect(timeProgress.remainingDurationMs).toBe(remainingDurationMs);
    },
  );

  it.each`
    situation                                     | renderDurationMs | done | total  | remainingDurationMs
    ${"nothing learned, too little done to tell"} | ${null}          | ${9} | ${100} | ${null}
    ${"learned, too little done to tell"}         | ${200_000}       | ${5} | ${100} | ${190_000}
    ${"every segment from the cache"}             | ${null}          | ${0} | ${0}   | ${0}
  `("says what remains of the montage video: $situation", ({ renderDurationMs, done, total, remainingDurationMs }) => {
    learned.renderDurationMs = renderDurationMs;
    const exportProgress = { ...HALF_RENDERED, done, total };
    expect(getExportTimeProgress(WORKLOAD, exportProgress, 60_000).remainingDurationMs).toBe(remainingDurationMs);
  });

  it("names no remaining time while volume levels are measured", () => {
    learned.renderDurationMs = 200_000;
    const measuring: ExportProgress = {
      ...HALF_RENDERED,
      exportStep: "volumeLevelMeasurement",
      done: 1,
      total: 3,
      exportFiles: null,
    };
    expect(getExportTimeProgress(WORKLOAD, measuring, 0).remainingDurationMs).toBeNull();
    expect(getExportTimeProgress(WORKLOAD, { ...measuring, done: 3 }, 0).remainingDurationMs).toBe(204_000);
  });

  it("counts down between two reports, and names no time any more once only the sound is missing", () => {
    // Given: the last segment is rendered
    const changeExportRun = vi.fn();
    const exportRunReporter = { abortSignal: new AbortController().signal, changeExportRun };
    const progress = createExportProgress(exportRunReporter, { ...WORKLOAD, imageCount: 20 }, WHOLE_EXPORT_RUN);
    const getRemainingDurationMs = () => changeExportRun.mock.lastCall![0].remainingDurationMs;
    progress.reportFiles([{ exportFileKind: "montageVideo", name: "Einsatz.mp4", state: "active", sizeBytes: null }]);
    progress.reportStep("montageVideo", 100, 100);
    expect(getRemainingDurationMs()).toBe(8000);
    // When, Then: a few seconds later without a report
    vi.advanceTimersByTime(3000);
    expect(getRemainingDurationMs()).toBe(5000);
    // When, Then: the sound of the video still is not done
    vi.advanceTimersByTime(8000);
    expect(getRemainingDurationMs()).toBeNull();
    // When, Then: stopped, it reports nothing more
    progress.stop();
    const callCount = changeExportRun.mock.calls.length;
    vi.advanceTimersByTime(5000);
    expect(changeExportRun.mock.calls.length).toBe(callCount);
  });

  it("starts no countdown for a report that arrives after it was stopped", () => {
    // Given: an export that ended before its first report, as when it is cancelled at once
    const changeExportRun = vi.fn();
    const exportRunReporter = { abortSignal: new AbortController().signal, changeExportRun };
    const progress = createExportProgress(exportRunReporter, WORKLOAD, WHOLE_EXPORT_RUN);
    progress.stop();
    // When: the check of the originals still reports what it had read
    progress.reportStep("originalsCheck", 1, 2);
    vi.advanceTimersByTime(5000);
    // Then
    expect(changeExportRun).not.toHaveBeenCalled();
    expect(vi.getTimerCount()).toBe(0);
  });

  it("says at once how little is left when the montage video turns out to be cached", () => {
    // Given: an export that is expected to render for 200 s
    learned.renderDurationMs = 200_000;
    const changeExportRun = vi.fn();
    const exportRunReporter = { abortSignal: new AbortController().signal, changeExportRun };
    const progress = createExportProgress(exportRunReporter, WORKLOAD, WHOLE_EXPORT_RUN);
    progress.reportFiles(createFiles("active"));
    progress.reportStep("sessionTranscript", 0, 1);
    expect(changeExportRun.mock.lastCall![0].remainingDurationMs).toBe(200_000);
    // When: every segment comes from the cache
    progress.reportStep("montageVideo", 0, 0);
    progress.stop();
    // Then: only the other files are left
    expect(changeExportRun.mock.lastCall![0].remainingDurationMs).toBeLessThanOrEqual(4000);
  });

  it("estimates the whole export only once the montage video can be estimated", () => {
    expect(estimateExportDurationMs(WORKLOAD)).toBeNull();
    expect(estimateExportDurationMs({ ...WORKLOAD, montageVideo: null, copiedBytes: 300e6 })).toBe(6000);
    learned.renderDurationMs = 200_000;
    expect(estimateExportDurationMs(WORKLOAD)).toBe(204_000);
  });

  it("puts a session into its stretch of an export of all sessions", () => {
    // Given: the second half of the run, with 40 s after it
    learned.renderDurationMs = 200_000;
    const changeExportRun = vi.fn();
    const exportRunReporter = { abortSignal: new AbortController().signal, changeExportRun };
    const runStretch = { startFraction: 0.5, lengthFraction: 0.5, remainingAfterwardsDurationMs: 40_000 };
    const progress = createExportProgress(exportRunReporter, WORKLOAD, runStretch);
    // When: half the montage video is rendered, as fast as learned
    vi.setSystemTime(1_000_000);
    progress.reportFiles(createFiles("active"));
    for (let done = 0; done < 50; done++) {
      progress.reportStep("montageVideo", done, 100);
      vi.advanceTimersByTime(2000);
    }
    progress.reportStep("montageVideo", 50, 100);
    progress.stop();
    // Then
    const [change] = changeExportRun.mock.lastCall!;
    expect(change.doneFraction).toBeCloseTo(0.5 + (0.5 * 104) / 204, 5);
    expect(change.remainingDurationMs).toBeCloseTo(140_000, -3);
  });

  it("names the position in the montage only while the montage video is rendered", () => {
    // Given
    const changeExportRun = vi.fn();
    const exportRunReporter = { abortSignal: new AbortController().signal, changeExportRun };
    const progress = createExportProgress(exportRunReporter, WORKLOAD, WHOLE_EXPORT_RUN);
    const montagePosition = { segmentIndex: 1 } as never;
    const getPosition = () => changeExportRun.mock.lastCall![0].exportProgress.montagePosition;
    // When, Then
    progress.noteMontagePosition(montagePosition);
    progress.reportStep("originalsCopy", 1, 2);
    expect(getPosition()).toBeNull();
    progress.reportStep("montageVideo", 1, 2);
    expect(getPosition()).toEqual(montagePosition);
    progress.stop();
  });
});

describe("asking the window for pictures", () => {
  const PDF = { id: "q1", fileName: "Heft.pdf" };
  const JPEG = new Uint8Array([1, 2, 3]);
  registerOverlayBridge();

  it("asks for a picture again when the page was reloaded meanwhile", async () => {
    // Given: a page that reloads at the first request, does not listen at the second yet and answers the third
    let requestCount = 0;
    const { webContents } = openExportWindow(setWindow, undefined, (channel, ...[requestId]) => {
      if (channel !== IPC.imageRefJPEGRequest) return;
      requestCount++;
      if (requestCount === 1) queueMicrotask(() => reloadPage(webContents));
      if (requestCount === 3)
        queueMicrotask(() => electron.listeners.get(IPC.imageRefJPEGReply)!(null, requestId, JPEG));
    });
    // When
    const imageRefJPEG = askRendererForImageRefJPEGs(webContents, new AbortController().signal)(PDF, {} as never);
    await vi.advanceTimersByTimeAsync(15_000);
    // Then
    expect(await imageRefJPEG).toEqual(Buffer.from(JPEG));
  });

  it("gives up on a picture when nobody answers, and at once on a cancel", async () => {
    const { webContents } = openExportWindow(setWindow);
    const controller = new AbortController();
    const askForImageRefJPEG = askRendererForImageRefJPEGs(webContents, controller.signal);
    // When: no answer for two minutes
    const unanswered = expect(askForImageRefJPEG(PDF, {} as never)).rejects.toThrow("did not deliver a picture");
    await vi.advanceTimersByTimeAsync(121_000);
    await unanswered;
    // When: cancelled after a reload
    const cancelled = expect(askForImageRefJPEG(PDF, {} as never)).rejects.toThrow("stop");
    reloadPage(webContents);
    await vi.advanceTimersByTimeAsync(0);
    controller.abort(new Error("stop"));
    await cancelled;
  });

  it("fails the montage video at once if the page was reloaded between two requests", async () => {
    // Given: the overlays of an export, before the first request
    const onRequest = vi.fn();
    const { webContents } = openExportWindow(setWindow, undefined, onRequest);
    const askForOverlays = askRendererForOverlays(webContents, new AbortController().signal);
    // When
    reloadPage(webContents);
    // Then
    await expect(askForOverlays({} as never, [{} as never], DEFAULT_FORMAT)).rejects.toThrow("surfaceGone");
    expect(onRequest).not.toHaveBeenCalled();
  });
});
