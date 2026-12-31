/**
 * Progress of the export of one session, put into the running export (`export-run.ts`): every report of the exporter
 * changes the current step, the file list or the position in the montage (issue #199), and the UI reads the whole state
 * from the last message. The share that is done and the time that is left come from `export-workload.ts`.
 */
import type { ExportFileProgress, ExportStep, MontagePosition } from "@feldspur/media";
import { toMilliseconds } from "@feldspur/core/time";
import type { ExportProgress } from "../../shared/api/index.ts";
import type { ExportRunReporter } from "./export-run.ts";
import { getExportTimeProgress, type ExportWorkload } from "./export-workload.ts";
import { createRemainingDurationCountdown } from "./remaining-duration.ts";

/** Which part of the running export one session is: the whole of it, or a stretch of an export of all sessions. */
export interface ExportRunStretch {
  /** Where the bar stands when the session starts, and how much of it the session fills; shares of the whole bar. */
  startFraction: number;
  lengthFraction: number;
  /** How long everything after this session takes; null while it cannot be said. */
  remainingAfterwardsDurationMs: number | null;
}

/** The progress of one export (`createExportProgress`). */
export type ExportProgressReporter = ReturnType<typeof createExportProgress>;

/** The remaining time also runs down while the export reports nothing (joining the video, reading a large file). */
const COUNTDOWN_INTERVAL_DURATION_MS = toMilliseconds({ seconds: 1 });
/**
 * If the montage video is not in the folder this long after its last segment, its sound is still being made (a long
 * session without video). How long that takes is unknown, so no remaining time is shown any more.
 */
const JOINING_DURATION_MS = toMilliseconds({ seconds: 10 });

/** An export of a single session: it is the whole run. */
export const WHOLE_EXPORT_RUN: ExportRunStretch = {
  startFraction: 0,
  lengthFraction: 1,
  remainingAfterwardsDurationMs: 0,
};

/**
 * Reports the progress of one session's export to the run, also between the exporter's reports, until it is stopped
 * (`stop`): the remaining time counts down.
 */
export function createExportProgress(
  { changeExportRun }: ExportRunReporter,
  exportWorkload: ExportWorkload,
  runStretch: ExportRunStretch,
) {
  let exportProgress: ExportProgress = {
    exportStep: "originalsCheck",
    done: 0,
    total: 1,
    exportFiles: null,
    montagePosition: null,
  };
  let montagePosition: MontagePosition | null = null;
  let montageVideoStartedEpochMs: number | null = null;
  let montageVideoRenderedEpochMs: number | null = null;
  let countdownTimer: ReturnType<typeof setInterval> | null = null;
  let countDown = createRemainingDurationCountdown();
  let isStopped = false;
  const report = (change: Partial<ExportProgress>, options: { canWait: boolean }) => {
    // A report after the end, from work that is still winding down, would start the countdown again, for good.
    if (isStopped) return;
    exportProgress = { ...exportProgress, ...change };
    countdownTimer ??= setInterval(() => report({}, { canWait: true }), COUNTDOWN_INTERVAL_DURATION_MS);
    const nowEpochMs = Date.now();
    const isMontageVideoStep = exportProgress.exportStep === "montageVideo";
    if (isMontageVideoStep && montageVideoStartedEpochMs === null) {
      montageVideoStartedEpochMs = nowEpochMs;
      // Only now it is known what comes from the cache. That can be nearly everything: no slow drift toward it.
      countDown = createRemainingDurationCountdown();
    }
    if (isMontageVideoStep && exportProgress.done >= exportProgress.total) montageVideoRenderedEpochMs ??= nowEpochMs;
    const isSoundAwaited =
      isMontageVideoStep &&
      montageVideoRenderedEpochMs !== null &&
      nowEpochMs - montageVideoRenderedEpochMs > JOINING_DURATION_MS;
    exportProgress.montagePosition = isMontageVideoStep ? montagePosition : null;
    const montageVideoElapsedDurationMs =
      montageVideoStartedEpochMs === null ? 0 : nowEpochMs - montageVideoStartedEpochMs;
    const { doneFraction, remainingDurationMs } = getExportTimeProgress(
      exportWorkload,
      exportProgress,
      montageVideoElapsedDurationMs,
    );
    const { startFraction, lengthFraction, remainingAfterwardsDurationMs } = runStretch;
    changeExportRun(
      {
        exportProgress,
        doneFraction: startFraction + lengthFraction * doneFraction,
        remainingDurationMs: countDown(
          remainingDurationMs === null || remainingAfterwardsDurationMs === null || isSoundAwaited
            ? null
            : remainingDurationMs + remainingAfterwardsDurationMs,
          nowEpochMs,
        ),
      },
      options,
    );
  };
  return {
    /** The export is over, however it ended: nothing is reported any more. */
    stop: () => {
      isStopped = true;
      if (countdownTimer !== null) clearInterval(countdownTimer);
    },
    /** Start and end of a step reach the window at once, what lies between them only now and then. */
    reportStep: (exportStep: ExportStep, done: number, total: number) =>
      report(
        { exportStep, done, total },
        { canWait: exportStep === exportProgress.exportStep && done !== 0 && done !== total },
      ),
    reportFiles: (exportFiles: ExportFileProgress[]) => report({ exportFiles }, { canWait: false }),
    /** Kept for the next report; on its own it reports nothing. */
    noteMontagePosition: (position: MontagePosition) => {
      montagePosition = position;
    },
    /** The files of the export with their state as last reported; empty before anything is written. */
    getExportFiles: (): ExportFileProgress[] => exportProgress.exportFiles ?? [],
  };
}
