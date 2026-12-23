/**
 * Progress of the export of one session, put into the running export (`export-run.ts`): every report of the exporter
 * changes the current step, the file list or the position in the montage (issue #199), and the UI reads the whole state
 * from the last message. The share that is done and the time that is left come from `export-workload.ts`.
 */
import type { ExportFileProgress, ExportStep, MontagePosition } from "@feldspur/media";
import type { ExportProgress } from "../shared/api.ts";
import type { ExportRunReporter } from "./export-run.ts";
import { getExportTimeProgress, type ExportWorkload } from "./export-workload.ts";

/** Which part of the running export one session is: the whole of it, or a stretch of an export of all sessions. */
export interface ExportRunStretch {
  /** Where the bar stands when the session starts, and how much of it the session fills; shares of the whole bar. */
  startFraction: number;
  lengthFraction: number;
  /** How long everything after this session takes; null while it cannot be said. */
  remainingAfterwardsDurationMs: number | null;
}

/** An export of a single session: it is the whole run. */
export const WHOLE_EXPORT_RUN: ExportRunStretch = {
  startFraction: 0,
  lengthFraction: 1,
  remainingAfterwardsDurationMs: 0,
};

/** Reports the progress of one session's export to the run. */
export function createExportProgress(
  { changeExportRun }: ExportRunReporter,
  exportWorkload: ExportWorkload,
  runStretch: ExportRunStretch,
) {
  let exportProgress: ExportProgress = {
    step: "originalsCheck",
    done: 0,
    total: 1,
    exportFiles: null,
    montagePosition: null,
  };
  let montagePosition: MontagePosition | null = null;
  let montageVideoStartedEpochMs: number | null = null;
  const report = (change: Partial<ExportProgress>, options: { canWait: boolean }) => {
    exportProgress = { ...exportProgress, ...change };
    if (exportProgress.step === "montageVideo") montageVideoStartedEpochMs ??= Date.now();
    exportProgress.montagePosition = exportProgress.step === "montageVideo" ? montagePosition : null;
    const montageVideoElapsedDurationMs =
      montageVideoStartedEpochMs === null ? 0 : Date.now() - montageVideoStartedEpochMs;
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
        remainingDurationMs:
          remainingDurationMs === null || remainingAfterwardsDurationMs === null
            ? null
            : remainingDurationMs + remainingAfterwardsDurationMs,
      },
      options,
    );
  };
  return {
    /** Start and end of a step reach the window at once, what lies between them only now and then. */
    reportStep: (step: ExportStep, done: number, total: number) =>
      report({ step, done, total }, { canWait: step === exportProgress.step && done !== 0 && done !== total }),
    reportFiles: (exportFiles: ExportFileProgress[]) => report({ exportFiles }, { canWait: false }),
    /** Kept for the next report; on its own it reports nothing. */
    noteMontagePosition: (position: MontagePosition) => {
      montagePosition = position;
    },
    /** The files of the export with their state as last reported; empty before anything is written. */
    getExportFiles: (): ExportFileProgress[] => exportProgress.exportFiles ?? [],
  };
}

/** The progress of one export (`createExportProgress`). */
export type ExportProgressReporter = ReturnType<typeof createExportProgress>;
