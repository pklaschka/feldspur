/**
 * How long rendering a montage video takes on this computer, learned from earlier exports like the size
 * (`montage-size.ts`). Learning is not built yet, so nothing is known.
 */
import type { MontageFormat } from "@feldspur/media";

/**
 * How long rendering a whole montage video takes.
 *
 * @returns null while this computer has not rendered one yet.
 */
export function estimateMontageRenderDurationMs(
  _montageDurationMs: number,
  _montageFormat: MontageFormat,
): number | null {
  return null;
}

/**
 * Remembers how long a montage video took, for the next estimate.
 *
 * @param renderDurationMs Of a video rendered completely anew (`ExportResult.montageRenderDurationMs`).
 */
export function learnMontageRenderDuration(
  _montageDurationMs: number,
  _montageFormat: MontageFormat,
  _renderDurationMs: number,
): void {}
