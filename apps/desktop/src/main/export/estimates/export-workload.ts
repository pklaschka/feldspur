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
  getMontageRenderWorkMs,
  getPictureScale,
  type MontageFormat,
  type PlannedExportFile,
  type SessionTranscript,
  isExportFileInFolder,
} from "@feldspur/media";
import { estimateMontageRenderDurationMs } from "./export-duration.ts";
import type { ExportProgress } from "../../../shared/api/index.ts";

/** What one export of a session has to do, as far as it decides how long it takes. */
export interface ExportWorkload {
  /** Originals that are read for the check at the start. */
  checkedBytes: number;
  /** Originals that are copied into the folder; 0 without copies. */
  copiedBytes: number;
  /** Images of the session transcript and the context, each made into a still. */
  imageCount: number;
  /** The montage video, if it is rendered; null if it is not chosen or kept in the folder. */
  montageVideo: {
    /** The work of rendering it (`getMontageRenderWorkMs`). */
    renderWorkMs: number;
    montageFormat: MontageFormat;
  } | null;
}

/** How far an export is, by time. */
export interface ExportTimeProgress {
  /** Share of the export that is done, 0 to 1, weighted by expected time. */
  doneFraction: number;
  /** Null while it cannot be said. */
  remainingDurationMs: number | null;
}

/** The parts of an export the bar and the time that is left are made of. */
type ExportPart = keyof ReturnType<typeof getPartDurationsMs>;

/** All files besides montage video and copies of the originals, together, without the stills in them. */
const OTHER_FILES_DURATION_MS = toMilliseconds({ seconds: 4 });
/** Making one still. */
const STILL_DURATION_MS = toMilliseconds({ milliseconds: 200 });
/** Reading or copying originals: 150 MB in a second. */
const ORIGINALS_BYTES_PER_MS = 150e6 / toMilliseconds({ seconds: 1 });
/** Rendering time in proportion to the rendering work for the bar, while this computer has not learned its own. */
const UNLEARNED_RENDER_RATIO = 0.5;
/**
 * Once this much of the rendering work is done, its speed so far says something about the rest. Not a time: a field day
 * often begins with an hour without video that is rendered within seconds, and promises far too little for the rest.
 */
const SPEED_KNOWN_AFTER_WORK_FRACTION = 0.1;
/** From this much of the rendering work on, only the speed so far counts and no longer what earlier exports taught. */
const ONLY_SPEED_COUNTS_AFTER_WORK_FRACTION = 0.5;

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
  const isWritten = (exportFileKind: PlannedExportFile["exportFileKind"]) =>
    plannedExportFiles.some(
      (plannedFile) =>
        plannedFile.exportFileKind === exportFileKind &&
        plannedFile.isChosen &&
        (rewriteAll || plannedFile.nextAction === "write"),
    );
  const originalsBytes = countOriginalsBytes(sessionTranscript.timelineInput.sources);
  const montageFormat = getMontageFormat(settings);
  return {
    checkedBytes: originalsBytes,
    copiedBytes: isWritten("originals") ? originalsBytes : 0,
    imageCount: [...sessionTranscript.entries, ...sessionTranscript.context].reduce(
      (imageSum, { images }) => imageSum + images.length,
      0,
    ),
    montageVideo: isWritten("montageVideo")
      ? { renderWorkMs: getMontageRenderWorkMs(sessionTranscript, montageFormat), montageFormat }
      : null,
  };
}

/**
 * How long writing the export takes, without the check of the originals before it.
 *
 * @returns null while this computer has not rendered a montage video yet and the export renders one.
 */
export function estimateExportDurationMs(exportWorkload: ExportWorkload): number | null {
  const montageVideoDurationMs = estimateMontageVideoDurationMs(exportWorkload);
  if (montageVideoDurationMs === null) return null;
  return (
    getOtherFilesDurationMs(exportWorkload) +
    getOriginalsDurationMs(exportWorkload.copiedBytes) +
    montageVideoDurationMs
  );
}

/** Weight of an export in the bar of an export of all sessions: its expected duration with the check. */
export function getExportWeightMs(exportWorkload: ExportWorkload): number {
  return Object.values(getPartDurationsMs(exportWorkload)).reduce(
    (durationSumMs, durationMs) => durationSumMs + durationMs,
    0,
  );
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
  const { exportStep, done, total } = exportProgress;
  if (exportStep === "finished") return { doneFraction: 1, remainingDurationMs: 0 };
  const partDurationsMs = getPartDurationsMs(exportWorkload);
  const partFractions = getPartFractions(exportProgress);
  let totalDurationMs = 0;
  let doneDurationMs = 0;
  for (const part of Object.keys(partDurationsMs) as ExportPart[]) {
    totalDurationMs += partDurationsMs[part];
    doneDurationMs += partDurationsMs[part] * partFractions[part];
  }
  const doneFraction = Math.min(1, doneDurationMs / totalDurationMs);
  const montageVideoRemainingDurationMs = getMontageVideoRemainingDurationMs(
    exportWorkload,
    exportProgress,
    partFractions.montageVideo,
    montageVideoElapsedDurationMs,
  );
  // Measuring volume levels decodes whole recordings; nobody knows how long the rest of it takes.
  const isMeasuring = exportStep === "volumeLevelMeasurement" && done < total;
  if (montageVideoRemainingDurationMs === null || isMeasuring) return { doneFraction, remainingDurationMs: null };
  const getRemainingDurationMs = (part: ExportPart) => partDurationsMs[part] * (1 - partFractions[part]);
  return {
    doneFraction,
    remainingDurationMs: Math.round(
      montageVideoRemainingDurationMs +
        getRemainingDurationMs("otherFiles") +
        getRemainingDurationMs("originalsCopy") +
        (isBeforeWriting(exportProgress) ? getRemainingDurationMs("originalsCheck") : 0),
    ),
  };
}

/** Expected duration of each part of an export, for weighting them in the bar; never null, so the bar always moves. */
function getPartDurationsMs(exportWorkload: ExportWorkload) {
  return {
    originalsCheck: getOriginalsDurationMs(exportWorkload.checkedBytes),
    originalsCopy: getOriginalsDurationMs(exportWorkload.copiedBytes),
    otherFiles: getOtherFilesDurationMs(exportWorkload),
    montageVideo: estimateMontageVideoDurationMs(exportWorkload) ?? getUnlearnedRenderDurationMs(exportWorkload),
  };
}

function getOriginalsDurationMs(bytes: number) {
  return bytes / ORIGINALS_BYTES_PER_MS;
}

function getOtherFilesDurationMs({ imageCount }: ExportWorkload) {
  return OTHER_FILES_DURATION_MS + imageCount * STILL_DURATION_MS;
}

/** A rough duration of rendering for the bar, while this computer has not learned it. */
function getUnlearnedRenderDurationMs({ montageVideo }: ExportWorkload) {
  return montageVideo
    ? montageVideo.renderWorkMs * getPictureScale(montageVideo.montageFormat) * UNLEARNED_RENDER_RATIO
    : 0;
}

/** How long the montage video takes; 0 if none is rendered, null while this computer has not learned it. */
function estimateMontageVideoDurationMs({ montageVideo }: ExportWorkload): number | null {
  if (!montageVideo) return 0;
  return estimateMontageRenderDurationMs(montageVideo.renderWorkMs, montageVideo.montageFormat);
}

/** Steps that run before anything is written. */
function isBeforeWriting({ exportStep, exportFiles }: ExportProgress) {
  return !exportFiles && (exportStep === "originalsCheck" || exportStep === "volumeLevelMeasurement");
}

/** The share of each part that is done, 0 to 1. */
function getPartFractions(exportProgress: ExportProgress): Record<ExportPart, number> {
  const { exportStep, done, total, exportFiles } = exportProgress;
  // A montage video whose segments all come from the cache is 0 of 0: nothing is left to render.
  const stepFraction = total > 0 ? Math.min(1, done / total) : exportStep === "montageVideo" ? 1 : 0;
  const getFileFraction = (exportFileKind: "originals" | "montageVideo", ownStep: ExportProgress["exportStep"]) => {
    const matchingExportFiles = exportFiles?.filter((exportFile) => exportFile.exportFileKind === exportFileKind) ?? [];
    if (matchingExportFiles.length > 0 && matchingExportFiles.every(isExportFileInFolder)) return 1;
    return exportStep === ownStep ? stepFraction : 0;
  };
  const otherFiles =
    exportFiles?.filter(({ exportFileKind }) => exportFileKind !== "originals" && exportFileKind !== "montageVideo") ??
    [];
  return {
    originalsCheck: exportStep === "originalsCheck" ? stepFraction : 1,
    originalsCopy: getFileFraction("originals", "originalsCopy"),
    montageVideo: getFileFraction("montageVideo", "montageVideo"),
    otherFiles: otherFiles.length ? otherFiles.filter(isExportFileInFolder).length / otherFiles.length : 0,
  };
}

/**
 * How long rendering the rest of the montage video takes: at the beginning by what earlier exports taught, the further
 * it is the more by the speed of this one.
 *
 * @param montageFraction Share of the rendering that is done.
 * @param elapsedDurationMs How long it has been rendering.
 * @returns null while neither is known.
 */
function getMontageVideoRemainingDurationMs(
  { montageVideo }: ExportWorkload,
  { exportStep, total }: ExportProgress,
  montageFraction: number,
  elapsedDurationMs: number,
): number | null {
  if (!montageVideo || montageFraction === 1) return 0;
  // While it is rendered, the work that is left is known exactly: segments from the cache are not part of it.
  const renderWorkMs = exportStep === "montageVideo" ? total : montageVideo.renderWorkMs;
  const learnedDurationMs = estimateMontageRenderDurationMs(renderWorkMs, montageVideo.montageFormat);
  if (montageFraction < SPEED_KNOWN_AFTER_WORK_FRACTION)
    return learnedDurationMs === null ? null : learnedDurationMs * (1 - montageFraction);
  const durationBySpeedMs = elapsedDurationMs / montageFraction;
  const speedWeight = Math.min(1, montageFraction / ONLY_SPEED_COUNTS_AFTER_WORK_FRACTION);
  const wholeDurationMs =
    durationBySpeedMs * speedWeight + (learnedDurationMs ?? durationBySpeedMs) * (1 - speedWeight);
  return wholeDurationMs * (1 - montageFraction);
}
