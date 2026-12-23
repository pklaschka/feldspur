/**
 * How long this computer takes to render a montage video.
 *
 * Learned like its size (`montage-size.ts`): after each export that rendered the whole video, the app remembers how
 * long it took compared with the length of the montage and the size of its picture (`learned-ratios.ts`). What the rest
 * of an export takes and how far a running one is: `export-workload.ts`.
 */
import { getPictureScale, log, type MontageFormat } from "@feldspur/media";
import { getLearnedRatio, learnRatio } from "./learned-ratios.ts";

/**
 * How long rendering a whole montage video takes.
 *
 * @returns null while this computer has not rendered one yet.
 */
export function estimateMontageRenderDurationMs(
  montageDurationMs: number,
  montageFormat: MontageFormat,
): number | null {
  const learnedRatio = getLearnedRatio("montageRenderDuration");
  return learnedRatio === null ? null : Math.round(montageDurationMs * getPictureScale(montageFormat) * learnedRatio);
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
    learnRatio("montageRenderDuration", ratio);
    log("export", `montage video took ${renderDurationMs} ms for ${montageDurationMs} ms, ratio ${ratio.toFixed(3)}`);
  } catch {
    // Only an estimate: if learning fails, the old one stays.
  }
}
