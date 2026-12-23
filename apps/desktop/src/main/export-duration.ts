/**
 * How long an export takes on this computer: the estimate before it starts and the remaining time while it runs.
 *
 * Only rendering the montage video is learned, like its size (`montage-size.ts`): after each export that rendered the
 * whole video, the app remembers in the user data folder (not in the project file) how long it took compared with the
 * length of the montage and the size of its picture. Everything else counts with fixed values.
 */
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { app } from "electron";
import { SECOND_DURATION_MS, toMilliseconds } from "@feldspur/core/time";
import { getPictureScale, log, type MontageFormat } from "@feldspur/media";

/** This many rendered videos feed into the estimate (the most recent). */
const KEPT_RATIO_COUNT = 5;
/** All files besides the montage video and the originals together. */
const OTHER_FILES_DURATION_MS = toMilliseconds({ seconds: 30 });
/** How fast originals are copied and checked. */
const ORIGINALS_BYTES_PER_SECOND = 150_000_000;
/** Without a learned estimate, a run says nothing about its remaining time before it is this old. */
const MIN_ELAPSED_DURATION_MS = toMilliseconds({ minutes: 1 });

const getDurationEstimateFilePath = () => join(app.getPath("userData"), "dauerschaetzung.json");

/**
 * The kept ratios of rendering time to length of the montage, for a picture as in the default format, most recent last;
 * none if the file is missing or unreadable.
 */
function getStoredDurationRatios(): number[] {
  try {
    const storedEstimate = JSON.parse(readFileSync(getDurationEstimateFilePath(), "utf8")) as { ratios?: unknown };
    return Array.isArray(storedEstimate.ratios)
      ? storedEstimate.ratios.filter((ratio): ratio is number => typeof ratio === "number" && ratio > 0)
      : [];
  } catch {
    return [];
  }
}

/**
 * How long rendering a whole montage video takes.
 *
 * @returns null while this computer has not rendered one yet.
 */
export function estimateMontageRenderDurationMs(
  montageDurationMs: number,
  montageFormat: MontageFormat,
): number | null {
  const ratios = getStoredDurationRatios();
  if (!ratios.length) return null;
  // Geometric mean, as for the size: half as long and twice as long cancel out.
  const ratio = Math.exp(ratios.reduce((logSum, storedRatio) => logSum + Math.log(storedRatio), 0) / ratios.length);
  return Math.round(montageDurationMs * getPictureScale(montageFormat) * ratio);
}

/**
 * Remembers how long a montage video took, for the next estimate.
 *
 * @param renderDurationMs Of a video rendered completely anew (`ExportResult.montageRenderDurationMs`).
 */
export function learnMontageRenderDuration(
  montageDurationMs: number,
  montageFormat: MontageFormat,
  renderDurationMs: number,
): void {
  if (montageDurationMs <= 0 || renderDurationMs <= 0) return;
  try {
    const ratio = renderDurationMs / montageDurationMs / getPictureScale(montageFormat);
    const ratios = [...getStoredDurationRatios(), ratio].slice(-KEPT_RATIO_COUNT);
    mkdirSync(dirname(getDurationEstimateFilePath()), { recursive: true });
    writeFileSync(getDurationEstimateFilePath(), JSON.stringify({ ratios }, null, 2));
    log("export", `montage video took ${renderDurationMs} ms for ${montageDurationMs} ms, ratio ${ratio.toFixed(3)}`);
  } catch {
    // Only an estimate: if learning fails, the old one stays.
  }
}

/** What an export writes, as far as it determines how long it takes. */
export interface ExportWorkload {
  /** The montage video, if it is rendered; null if it is not chosen or stays in the folder. */
  montageVideo: { montageDurationMs: number; montageFormat: MontageFormat } | null;
  /** Size of the originals that are copied; 0 without copies. */
  originalsBytes: number;
}

/**
 * How long an export takes with everything it writes.
 *
 * @returns null if it renders the montage video and this computer has not rendered one yet.
 */
export function estimateExportDurationMs({ montageVideo, originalsBytes }: ExportWorkload): number | null {
  const montageRenderDurationMs = montageVideo
    ? estimateMontageRenderDurationMs(montageVideo.montageDurationMs, montageVideo.montageFormat)
    : 0;
  if (montageRenderDurationMs === null) return null;
  const originalsDurationMs = SECOND_DURATION_MS * (originalsBytes / ORIGINALS_BYTES_PER_SECOND);
  return Math.round(montageRenderDurationMs + OTHER_FILES_DURATION_MS + originalsDurationMs);
}

/**
 * How long a running export still takes: the part of the estimate that is not done yet, or, without an estimate, at the
 * speed so far.
 *
 * @param estimatedDurationMs Of the whole export (`estimateExportDurationMs`); null if it could not be said.
 * @param doneFraction Share of the whole export that is done, 0 to 1.
 * @param elapsedDurationMs Since the export started.
 * @returns null while it cannot be said.
 */
export function estimateRemainingExportDurationMs({
  estimatedDurationMs,
  doneFraction,
  elapsedDurationMs,
}: {
  estimatedDurationMs: number | null;
  doneFraction: number;
  elapsedDurationMs: number;
}): number | null {
  const openFraction = Math.min(1, Math.max(0, 1 - doneFraction));
  if (estimatedDurationMs !== null) return Math.round(estimatedDurationMs * openFraction);
  if (doneFraction <= 0 || elapsedDurationMs < MIN_ELAPSED_DURATION_MS) return null;
  return Math.round((elapsedDurationMs / doneFraction) * openFraction);
}
