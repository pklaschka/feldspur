/**
 * How long this computer takes to render a montage video.
 *
 * Learned like its size (`montage-size.ts`): after each export that rendered the whole video, the app remembers in the
 * user data folder (not in the project file) how long it took compared with the length of the montage and the size of
 * its picture. What the rest of an export takes and how far a running one is: `export-workload.ts`.
 */
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { app } from "electron";
import { getPictureScale, log, type MontageFormat } from "@feldspur/media";

/** This many rendered videos feed into the estimate (the most recent). */
const KEPT_RATIO_COUNT = 5;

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
