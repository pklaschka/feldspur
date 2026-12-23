/**
 * How long an export takes and how far it is: what an export has to do (`ExportWorkload`), the estimate from it before
 * the start (“Dauert etwa 20 Minuten”), and during the run the share that is done and the time that is left. The
 * montage video takes the longest by far; how long is learned on this computer (`export-duration.ts`). Everything else
 * counts with fixed values.
 */
import type { ExportSettings } from "@feldspur/core";
import { toMilliseconds } from "@feldspur/core/time";
import {
  countOriginalsBytes,
  getMontageFormat,
  type MontageFormat,
  type PlannedExportFile,
  type SessionTranscript,
  isExportFileInFolder,
} from "@feldspur/media";
import type { ExportProgress } from "../shared/api.ts";
import { estimateMontageRenderDurationMs } from "./export-duration.ts";

/** What one export of a session has to do, as far as it decides how long it takes. */
export interface ExportWorkload {
  /** Originals that are read for the check at the start. */
  checkedBytes: number;
  /** Originals that are copied into the folder; 0 without copies. */
  copiedBytes: number;
  /** The montage video, if it is rendered; null if it is not chosen or kept in the folder. */
  montageVideo: { montageDurationMs: number; montageFormat: MontageFormat } | null;
}

/** All files besides montage video and copies of the originals, together. */
const OTHER_FILES_DURATION_MS = toMilliseconds({ seconds: 30 });
/** Reading or copying originals. */
const ORIGINALS_BYTES_PER_SECOND = 150e6;
/** Rendering time per montage time for the bar, while this computer has not learned its own. */
const UNLEARNED_RENDER_RATIO = 0.5;
/** Only after this long does the speed so far say something about the rest of the montage video. */
const SPEED_KNOWN_AFTER_DURATION_MS = toMilliseconds({ minutes: 1 });

const getOriginalsDurationMs = (bytes: number) => (bytes / ORIGINALS_BYTES_PER_SECOND) * 1000;

/**
 * What an export with these settings has to do.
 *
 * @param plannedExportFiles What it does with each kind of file (`planExportFiles`).
 * @param rewriteAll Also what could be kept is written.
 */
export function getExportWorkload(
  sessionTranscript: SessionTranscript,
  settings: ExportSettings,
  plannedExportFiles: readonly PlannedExportFile[],
  rewriteAll = false,
): ExportWorkload {
  const isWritten = (kind: PlannedExportFile["kind"]) =>
    plannedExportFiles.some(
      (plannedFile) =>
        plannedFile.kind === kind && plannedFile.isChosen && (rewriteAll || plannedFile.nextAction === "write"),
    );
  const originalsBytes = countOriginalsBytes(sessionTranscript.input.sources);
  return {
    checkedBytes: originalsBytes,
    copiedBytes: isWritten("originals") ? originalsBytes : 0,
    montageVideo: isWritten("montageVideo")
      ? { montageDurationMs: sessionTranscript.plan.durationMs, montageFormat: getMontageFormat(settings) }
      : null,
  };
}

/** How long the montage video takes; 0 if none is rendered, null while this computer has not learned it. */
function estimateMontageVideoDurationMs({ montageVideo }: ExportWorkload): number | null {
  if (!montageVideo) return 0;
  return estimateMontageRenderDurationMs(montageVideo.montageDurationMs, montageVideo.montageFormat);
}

/**
 * How long writing the export takes, without the check of the originals before it.
 *
 * @returns null while this computer has not rendered a montage video yet and the export renders one.
 */
export function estimateExportDurationMs(exportWorkload: ExportWorkload): number | null {
  const montageVideoDurationMs = estimateMontageVideoDurationMs(exportWorkload);
  if (montageVideoDurationMs === null) return null;
  return OTHER_FILES_DURATION_MS + getOriginalsDurationMs(exportWorkload.copiedBytes) + montageVideoDurationMs;
}

/** Expected duration of each part of an export, for weighting them in the bar; never null, so the bar always moves. */
function getPartDurationsMs(exportWorkload: ExportWorkload) {
  return {
    originalsCheck: getOriginalsDurationMs(exportWorkload.checkedBytes),
    originalsCopy: getOriginalsDurationMs(exportWorkload.copiedBytes),
    otherFiles: OTHER_FILES_DURATION_MS,
    montageVideo:
      estimateMontageVideoDurationMs(exportWorkload) ??
      (exportWorkload.montageVideo?.montageDurationMs ?? 0) * UNLEARNED_RENDER_RATIO,
  };
}

/** The parts of an export the bar and the time that is left are made of. */
type ExportPart = keyof ReturnType<typeof getPartDurationsMs>;

/** Weight of an export in the bar of an export of all sessions: its expected duration with the check. */
export const getExportWeightMs = (exportWorkload: ExportWorkload): number =>
  Object.values(getPartDurationsMs(exportWorkload)).reduce(
    (durationSumMs, durationMs) => durationSumMs + durationMs,
    0,
  );

/** Steps that run before anything is written. */
const isBeforeWriting = ({ step, exportFiles }: ExportProgress) =>
  !exportFiles && (step === "originalsCheck" || step === "volumeLevelMeasurement");

/** The share of each part that is done, 0 to 1. */
function getPartFractions(exportProgress: ExportProgress): Record<ExportPart, number> {
  const { step, done, total, exportFiles } = exportProgress;
  const stepFraction = total > 0 ? Math.min(1, done / total) : 0;
  const getFileFraction = (kind: "originals" | "montageVideo", ownStep: ExportProgress["step"]) => {
    const filesOfKind = exportFiles?.filter((exportFile) => exportFile.kind === kind) ?? [];
    if (filesOfKind.length > 0 && filesOfKind.every(isExportFileInFolder)) return 1;
    return step === ownStep ? stepFraction : 0;
  };
  const otherFiles = exportFiles?.filter(({ kind }) => kind !== "originals" && kind !== "montageVideo") ?? [];
  return {
    originalsCheck: step === "originalsCheck" ? stepFraction : 1,
    originalsCopy: getFileFraction("originals", "originalsCopy"),
    montageVideo: getFileFraction("montageVideo", "montageVideo"),
    otherFiles: otherFiles.length ? otherFiles.filter(isExportFileInFolder).length / otherFiles.length : 0,
  };
}

/** How far an export is, by time. */
export interface ExportTimeProgress {
  /** Share of the export that is done, 0 to 1, weighted by expected time. */
  doneFraction: number;
  /** Null while it cannot be said. */
  remainingDurationMs: number | null;
}

/**
 * How far a running export is.
 *
 * @param montageVideoElapsedDurationMs How long the montage video has been rendering; 0 before it.
 */
export function getExportTimeProgress(
  exportWorkload: ExportWorkload,
  exportProgress: ExportProgress,
  montageVideoElapsedDurationMs: number,
): ExportTimeProgress {
  if (exportProgress.step === "finished") return { doneFraction: 1, remainingDurationMs: 0 };
  const partDurationsMs = getPartDurationsMs(exportWorkload);
  const partFractions = getPartFractions(exportProgress);
  let totalDurationMs = 0;
  let doneDurationMs = 0;
  for (const part of Object.keys(partDurationsMs) as ExportPart[]) {
    totalDurationMs += partDurationsMs[part];
    doneDurationMs += partDurationsMs[part] * partFractions[part];
  }
  const getRemainingDurationMs = (part: ExportPart) => partDurationsMs[part] * (1 - partFractions[part]);
  const montageFraction = partFractions.montageVideo;
  const getMontageVideoRemainingDurationMs = (): number | null => {
    if (!exportWorkload.montageVideo || montageFraction === 1) return 0;
    if (estimateMontageVideoDurationMs(exportWorkload) !== null) return getRemainingDurationMs("montageVideo");
    // Nothing learned: the speed so far, once it is worth something.
    if (montageVideoElapsedDurationMs < SPEED_KNOWN_AFTER_DURATION_MS || montageFraction === 0) return null;
    return (montageVideoElapsedDurationMs * (1 - montageFraction)) / montageFraction;
  };
  const montageVideoRemainingDurationMs = getMontageVideoRemainingDurationMs();
  return {
    doneFraction: Math.min(1, doneDurationMs / totalDurationMs),
    remainingDurationMs:
      montageVideoRemainingDurationMs === null
        ? null
        : Math.round(
            montageVideoRemainingDurationMs +
              getRemainingDurationMs("otherFiles") +
              getRemainingDurationMs("originalsCopy") +
              (isBeforeWriting(exportProgress) ? getRemainingDurationMs("originalsCheck") : 0),
          ),
  };
}
