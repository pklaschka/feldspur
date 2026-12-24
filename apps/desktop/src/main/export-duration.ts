/**
 * How long this computer takes to render a montage video.
 *
 * Learned like its size (`montage-size.ts`): after each export that rendered the whole video, the app remembers how
 * long it took compared with the work it was (`getMontageRenderWorkSeconds`, a minute without video is far less than one
 * with) and the size of its picture (`learned-ratios.ts`). What the rest of an export takes and how far a running one
 * is: `export-workload.ts`.
 */
import { SECOND_DURATION_MS } from "@feldspur/core/time";
import { getPictureScale, log, type MontageFormat } from "@feldspur/media";
import { getLearnedRatio, learnRatio } from "./learned-ratios.ts";

/** Under which name the ratios of a format are kept: how the time grows with the picture differs per computer. */
const getMontageKind = ({ height, fps }: MontageFormat) => `${height}p${fps}`;

/**
 * How long rendering a montage video takes.
 *
 * @param renderWorkSeconds The work of rendering it (`getMontageRenderWorkSeconds`).
 * @returns null while this computer has not rendered one yet.
 */
export function estimateMontageRenderDurationMs(
  renderWorkSeconds: number,
  montageFormat: MontageFormat,
): number | null {
  const learnedRatio = getLearnedRatio("montageRenderDuration", getMontageKind(montageFormat));
  if (learnedRatio === null) return null;
  return Math.round(renderWorkSeconds * SECOND_DURATION_MS * getPictureScale(montageFormat) * learnedRatio);
}

/**
 * Remembers how long a montage video took, for the next estimate.
 *
 * @param renderDurationMs Of a video rendered completely anew (`ExportResult.montageRenderDurationMs`).
 */
export function learnMontageRenderDuration(
  renderWorkSeconds: number,
  montageFormat: MontageFormat,
  renderDurationMs: number,
): void {
  if (renderWorkSeconds <= 0 || renderDurationMs <= 0) return;
  try {
    const ratio = renderDurationMs / (renderWorkSeconds * SECOND_DURATION_MS) / getPictureScale(montageFormat);
    learnRatio("montageRenderDuration", getMontageKind(montageFormat), ratio);
    log(
      "export",
      `montage video took ${renderDurationMs} ms for ${renderWorkSeconds} s of work, ratio ${ratio.toFixed(3)}`,
    );
  } catch {
    // Only an estimate: if learning fails, the old one stays.
  }
}
