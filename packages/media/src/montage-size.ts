/**
 * How large the montage video becomes: the estimate before an export, and how much picture a format needs, which also
 * sets the upper bit rate of the encoders (`montage-encoder.ts`).
 */
import { DEFAULT_FORMAT, type MontageFormat, getWidthFor } from "./layout.ts";
import { type Id } from "@feldspur/core";
import { type MontageQuality } from "@feldspur/core/montage";
import { type MontageShot, planShots } from "./montage-shots.ts";
import { type SessionTranscript } from "./session-transcript.ts";

/**
 * Image with running video, kbit/s, for the size estimate: a medium value. The encoders aim for quality, not a bit rate
 * (see `encoders`); calm images lie below, busy ones above. The learned factor in the app evens out the rest.
 */
const VIDEO_KBPS = 3000;
/**
 * Size of the image with running video at each quality level, compared with the balanced one: the mean of calm, medium
 * and very busy invented images with libx264 and OpenH264 at the levels of `montage-encoder.ts` (small: 0.38 to 0.69,
 * high: 1.6 to 3.1). The hardware encoders of macOS and Windows are not measured. An image without running video counts
 * the same at every level: it is a few kbit/s either way.
 */
const QUALITY_SIZE_FACTOR = {
  small: 0.55,
  balanced: 1,
  high: 1.9,
} as const satisfies Record<MontageQuality, number>;

/** Audio track 1 (mix or main source) and each track per device, kbit/s. */
export const MIX_KBPS = 160;
export const DEVICE_TRACK_KBPS = 128;

/**
 * Image without running video (card, time of day on an empty background), kbit/s. Hardware encoders save less there
 * than libx264; the value lies in between, the learned factor in the app evens out the rest.
 */
const STILL_KBPS = 600;

/**
 * How much image a format needs compared with 1280 × 720 at 25 frames/s (issue #250), for the size estimate and the
 * upper bit rate limit: linear with the number of pixels, with the square root of the frame rate. Fewer frames per
 * second save less than their share, because more changes between two frames. Without video (`still`) there is only one
 * frame per second anyway; there only the pixels count.
 */
export function getPictureScale(format: MontageFormat, still = false): number {
  const pixels =
    (getWidthFor(format.height) * format.height) / (getWidthFor(DEFAULT_FORMAT.height) * DEFAULT_FORMAT.height);
  return still ? pixels : pixels * Math.sqrt(format.fps / DEFAULT_FORMAT.fps);
}

/** Image bit rate with running video in format `format`, kbit/s, for the size estimate. */
const getVideoKbps = (format: MontageFormat): number =>
  VIDEO_KBPS * getPictureScale(format) * QUALITY_SIZE_FACTOR[format.quality];

/**
 * Approximate size of the montage video in bytes, shot by shot: full image bit rate only where a video runs,
 * otherwise hardly anything; audio only where an audio source runs (silence costs almost nothing in AAC). `video` is
 * the video with audio track 1, `deviceTracks` is added with one track per device (only from two devices with audio).
 * An estimate; depending on encoder and image the real file deviates.
 */
export function estimateMontageBytes(
  sessionTranscript: SessionTranscript,
  format: MontageFormat = DEFAULT_FORMAT,
  shots: MontageShot[] = planShots(sessionTranscript, format.fps),
): { video: number; deviceTracks: number } {
  const countBytes = (kbps: number, frames: number) => ((kbps * 1000) / 8) * (frames / format.fps);
  const videoKbps = getVideoKbps(format);
  const stillKbps = STILL_KBPS * getPictureScale(format, true);
  let video = 0;
  const perDevice = new Map<Id, number>();
  for (const shot of shots) {
    const frames = shot.endFrame - shot.startFrame;
    video += countBytes(shot.videos.length ? videoKbps : stillKbps, frames);
    if (shot.audios.length) video += countBytes(MIX_KBPS, frames);
    for (const id of new Set(
      shot.audios.map((audio) => audio.source.deviceId).filter((deviceId): deviceId is Id => !!deviceId),
    ))
      perDevice.set(id, (perDevice.get(id) ?? 0) + countBytes(DEVICE_TRACK_KBPS, frames));
  }
  const tracks = [...perDevice.values()];
  return {
    video: Math.round(video),
    deviceTracks: tracks.length >= 2 ? Math.round(tracks.reduce((byteSum, trackBytes) => byteSum + trackBytes, 0)) : 0,
  };
}

/**
 * Approximate size of one hour of montage video in bytes, with video running all the time and the mix as the only
 * audio track (“etwa 0,6 GB je Stunde” on the page “Vorgaben für die Ausgabe”).
 *
 * @param sizeFactor What this computer learned about the estimate (`getSizeFactor` in the app); 1 without it.
 */
export function estimateMontageBytesPerHour(format: MontageFormat, sizeFactor: number): number {
  const kbps = getVideoKbps(format) + MIX_KBPS;
  return Math.round(((kbps * 1000) / 8) * 3600 * sizeFactor);
}
