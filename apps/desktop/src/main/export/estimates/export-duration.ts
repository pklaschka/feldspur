/**
 * How long this computer takes to render a montage video.
 *
 * Learned like its size (`montage-size.ts`): after each export that rendered the whole video, the app remembers how
 * long it took compared with the work it was (`getMontageRenderWorkMs`, a minute without video is far less than one
 * with) and the size of its picture (`learned-ratios.ts`). What the rest of an export takes and how far a running one
 * is: `export-workload.ts`.
 */
import { getPictureScale, log, type MontageFormat } from "@feldspur/media";
import { getLearnedRatio, learnRatio } from "./learned-ratios.ts";

/**
 * How long rendering a montage video takes.
 *
 * @param renderWorkMs The work of rendering it (`getMontageRenderWorkMs`).
 * @returns null while this computer has not rendered one yet.
 */
export function estimateMontageRenderDurationMs(renderWorkMs: number, montageFormat: MontageFormat): number | null {
  const learnedRatio = getLearnedRatio("montageRenderDuration", getMontageVideoKind(montageFormat));
  if (learnedRatio === null) return null;
  return Math.round(renderWorkMs * getPictureScale(montageFormat) * learnedRatio);
}

/**
 * Remembers how long a montage video took, for the next estimate.
 *
 * @param renderDurationMs Of a video rendered entirely from scratch (`ExportResult.montageRenderDurationMs`).
 */
export function learnMontageRenderDuration(
  renderWorkMs: number,
  montageFormat: MontageFormat,
  renderDurationMs: number,
): void {
  if (renderWorkMs <= 0 || renderDurationMs <= 0) return;
  try {
    const ratio = renderDurationMs / renderWorkMs / getPictureScale(montageFormat);
    learnRatio("montageRenderDuration", getMontageVideoKind(montageFormat), ratio);
    log(
      "export",
      `montage video took ${renderDurationMs} ms for ${Math.round(renderWorkMs)} ms of work, ratio ${ratio.toFixed(3)}`,
    );
  } catch {
    // Only an estimate: if learning fails, the old one stays.
  }
}

/** Under which name the ratios of a format are kept: how the time grows with the picture differs per computer. */
function getMontageVideoKind({ height, fps }: MontageFormat) {
  return `${height}p${fps}`;
}
