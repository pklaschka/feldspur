/**
 * Size estimate of the montage video, refined on this computer. How big the file really gets depends on the encoder
 * (VideoToolbox, Media Foundation, libx264 …) and on the picture. After each export the app remembers by which factor
 * the estimate was off (`learned-ratios.ts`), and applies it in future.
 *
 * Context: `session-export-overview.ts` shows the estimate in the room “Ausgabe” (`estimateMontageSize`), `export.ts`
 * learns after each export that rendered a video (`learnMontageSize`). The base estimate comes from `packages/media`.
 */
import { statSync } from "node:fs";
import { estimateMontageBytes, log, type MontageFormat, type SessionTranscript } from "@feldspur/media";
import { getLearnedRatio, learnRatio } from "./learned-ratios.ts";

/** By which factor the real size differs from the base estimate on this computer; 1 without exports. */
export const getSizeFactor = (): number => getLearnedRatio("montageSize") ?? 1;

/** Estimated size in bytes in the format `format` (resolution, frame rate, quality), with the learned factor. */
export function estimateMontageSize(
  sessionTranscript: SessionTranscript,
  format: MontageFormat,
): {
  video: number;
  deviceTracks: number;
} {
  const baseEstimate = estimateMontageBytes(sessionTranscript, format);
  const sizeFactor = getSizeFactor();
  return {
    video: Math.round(baseEstimate.video * sizeFactor),
    deviceTracks: Math.round(baseEstimate.deviceTracks * sizeFactor),
  };
}

/** After an export: compare the video's real size with the estimate and update the factor. */
export function learnMontageSize(
  sessionTranscript: SessionTranscript,
  videoPath: string,
  deviceTracks: boolean,
  format: MontageFormat,
): void {
  try {
    const baseEstimate = estimateMontageBytes(sessionTranscript, format);
    const estimatedBytes = baseEstimate.video + (deviceTracks ? baseEstimate.deviceTracks : 0);
    const actualBytes = statSync(videoPath).size;
    if (estimatedBytes <= 0 || actualBytes <= 0) return;
    learnRatio("montageSize", actualBytes / estimatedBytes);
    log(
      "export",
      `montage video size: estimated ${estimatedBytes} B, actual ${actualBytes} B, factor now ${getSizeFactor().toFixed(2)}`,
    );
  } catch {
    // Only an estimate: if learning fails, the old factor stays.
  }
}
