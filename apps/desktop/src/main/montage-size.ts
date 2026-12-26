/**
 * Size estimate of the montage video, refined on this computer. How big the file really gets depends on the encoder
 * (VideoToolbox, Media Foundation, libx264 …) and on the picture. After each export the app remembers by which factor
 * the estimate of the picture was off (`learned-ratios.ts`), separately for each quality level, because what a level
 * costs compared with another one depends on the encoder and on the material. The sound has a fixed bit rate and is not
 * part of the factor.
 *
 * Context: `session-export-overview.ts` shows the estimate in the room “Ausgabe” (`estimateMontageSize`),
 * `session-export.ts` learns after each export that rendered a video (`learnMontageSize`). The base estimate comes from
 * `packages/media`.
 */
import { statSync } from "node:fs";
import {
  estimateMontageBytes,
  log,
  type MontageFormat,
  type MontageQuality,
  type SessionTranscript,
} from "@feldspur/media";
import { getLearnedRatio, learnRatio } from "./learned-ratios.ts";

/**
 * By which factor the real size of the picture differs from the base estimate on this computer: what exports in this
 * quality level taught, otherwise what those in other levels did; 1 without exports.
 */
export function getLearnedPictureSizeFactor(quality: MontageQuality): number {
  return getLearnedRatio("montagePictureSize", quality) ?? 1;
}

/** Estimated size in bytes in the format `format` (resolution, frame rate, quality), with the learned factor. */
export function estimateMontageSize(
  sessionTranscript: SessionTranscript,
  format: MontageFormat,
): {
  video: number;
  deviceTracks: number;
} {
  return estimateMontageBytes(sessionTranscript, format, { sizeFactor: getLearnedPictureSizeFactor(format.quality) });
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
    const actualPictureBytes = actualBytes - (estimatedBytes - baseEstimate.picture);
    // Nothing to learn where the sound alone fills the file.
    if (baseEstimate.picture <= 0 || actualPictureBytes <= 0) return;
    learnRatio("montagePictureSize", format.quality, actualPictureBytes / baseEstimate.picture);
    log(
      "export",
      `montage video size: estimated ${estimatedBytes} B, actual ${actualBytes} B, factor of the picture (${format.quality}) now ${getLearnedPictureSizeFactor(format.quality).toFixed(2)}`,
    );
  } catch {
    // Only an estimate: if learning fails, the old factor stays.
  }
}
