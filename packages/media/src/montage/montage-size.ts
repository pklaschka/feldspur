/**
 * How large the montage video becomes: the estimate before an export, and how much picture a format needs, which also
 * sets the upper bit rate of the encoders (`montage-encoder.ts`).
 */
import { type Id } from "@feldspur/core";
import { type MontageQuality } from "@feldspur/core/montage";
import { type MontageShot, planShots } from "./montage-shots.ts";
import { DEFAULT_FORMAT, getWidthFor, type MontageFormat, type RESOLUTIONS } from "./layout.shared.ts";
import type { SessionTranscript } from "../session-transcript/index.shared.ts";

/** What `estimateMontageBytes` says about the size of a montage video, in bytes. */
interface MontageBytesEstimate {
  /** The video with audio track 1. */
  video: number;
  /** Added with one track per device; 0 with fewer than two devices with audio. */
  deviceTracks: number;
  /** The part of `video` that is image: only here the estimate can be far off, sound has a fixed bit rate. */
  picture: number;
}

/**
 * Image with running video, kbit/s, for the size estimate: a medium value. The encoders aim for quality, not a bit rate
 * (see `getEncoderCandidates` in `montage-encoder.ts`); calm images lie below, busy ones above. The learned factor in
 * the app evens out the rest.
 */
const VIDEO_KBPS = 3000;
/**
 * Size of the image with running video at each quality level, compared with the balanced one. Depends on the encoder,
 * because the levels ask each one for something else (`montage-encoder.ts`); every system has its own in the app.
 */
const QUALITY_SIZE_FACTORS = {
  /** VideoToolbox (macOS), from one session of a minute exported in all three levels (Zuri, 24.12.2026). */
  videoToolbox: { small: 0.43, balanced: 1, high: 2.25 },
  /** OpenH264 (Linux): the mean of calm, medium and very busy invented images (small 0.50 to 0.69, high 1.6 to 2.4). */
  openH264: { small: 0.61, balanced: 1, high: 1.8 },
  /** Not measured (Media Foundation on Windows): the middle of all measured encoders, also libx264 (0.49 and 2.1). */
  unmeasured: { small: 0.5, balanced: 1, high: 2.05 },
} as const satisfies Record<string, Record<MontageQuality, number>>;

/** Audio track 1 (mix or main source) and each track per device, kbit/s. */
export const MIX_KBPS = 160;
export const DEVICE_TRACK_KBPS = 128;

/**
 * Image without running video (card, time of day on an empty background), kbit/s: one frame per second. Measured are 13
 * to 22 with libx264 and up to 50 with OpenH264; hardware encoders save less, so the value lies above.
 */
const STILL_KBPS = 100;

/**
 * Size of the image with running video at each frame height, compared with 720 pixels at equal quality: small images
 * need more per pixel. Measured with libx264 (360: 0.30 to 0.37, 1080: 1.7 to 3.3); 540 lies in between.
 */
const SIZE_BY_HEIGHT = { 360: 0.34, 540: 0.62, 720: 1, 1080: 2.4 } as const satisfies Record<
  (typeof RESOLUTIONS)[number],
  number
>;

/**
 * How much image a format has compared with 1280 × 720 at 25 frames/s (issue #250), for the upper bit rate limit and
 * the time rendering takes: linear with the number of pixels, with the square root of the frame rate. Fewer frames per
 * second save less than their share, because more changes between two frames. Without video (`still`) there is only one
 * frame per second anyway; there only the pixels count.
 */
export function getPictureScale(format: MontageFormat, still = false): number {
  const pixels =
    (getWidthFor(format.height) * format.height) / (getWidthFor(DEFAULT_FORMAT.height) * DEFAULT_FORMAT.height);
  return still ? pixels : pixels * Math.sqrt(format.fps / DEFAULT_FORMAT.fps);
}

/**
 * Approximate size of the montage video in bytes, shot by shot: full image bit rate only where a video runs,
 * otherwise hardly anything; audio only where an audio source runs (silence costs almost nothing in AAC).
 *
 * How exact it can be: sound is known, the image depends on what was filmed. Calm images need a tenth of what moving
 * water or leaves need at the same quality, so without a learned factor half or twice as much is possible.
 *
 * @param options.shots The shots of the montage, if they are known already.
 * @param options.sizeFactor What this computer learned about the image (`getLearnedPictureSizeFactor` in the app); 1 without it.
 * @param options.platform For tests; by default the system Feldspur runs on.
 */
export function estimateMontageBytes(
  sessionTranscript: SessionTranscript,
  format: MontageFormat = DEFAULT_FORMAT,
  options: { shots?: readonly MontageShot[]; sizeFactor?: number; platform?: NodeJS.Platform } = {},
): MontageBytesEstimate {
  const { shots = planShots(sessionTranscript, format.fps), sizeFactor = 1, platform } = options;
  const countBytes = (kbps: number, frames: number) => ((kbps * 1000) / 8) * (frames / format.fps);
  const videoKbps = getVideoKbps(format, platform) * sizeFactor;
  const stillKbps = STILL_KBPS * getPictureScale(format, true) * sizeFactor;
  let picture = 0;
  let mix = 0;
  const perDevice = new Map<Id, number>();
  for (const shot of shots) {
    const frames = shot.endFrame - shot.startFrame;
    picture += countBytes(shot.videos.length ? videoKbps : stillKbps, frames);
    if (shot.audios.length) mix += countBytes(MIX_KBPS, frames);
    for (const id of new Set(
      shot.audios.map((audio) => audio.source.deviceId).filter((deviceId): deviceId is Id => !!deviceId),
    ))
      perDevice.set(id, (perDevice.get(id) ?? 0) + countBytes(DEVICE_TRACK_KBPS, frames));
  }
  const tracks = [...perDevice.values()];
  return {
    video: Math.round(picture + mix),
    deviceTracks: tracks.length >= 2 ? Math.round(tracks.reduce((byteSum, trackBytes) => byteSum + trackBytes, 0)) : 0,
    picture: Math.round(picture),
  };
}

/**
 * Approximate size of one hour of montage video in bytes, with video running all the time and the mix as the only
 * audio track (“etwa 0,6 GB je Stunde” on the page “Vorgaben für die Ausgabe”).
 *
 * @param sizeFactor What this computer learned about the image (`getLearnedPictureSizeFactor` in the app); 1 without it.
 */
export function estimateMontageBytesPerHour(format: MontageFormat, sizeFactor: number): number {
  const kbps = getVideoKbps(format) * sizeFactor + MIX_KBPS;
  return Math.round(((kbps * 1000) / 8) * 3600);
}

/** Image bit rate with running video in format `format`, kbit/s, for the size estimate. */
function getVideoKbps(format: MontageFormat, platform: NodeJS.Platform = process.platform): number {
  const heightFactor = (SIZE_BY_HEIGHT as Record<number, number>)[format.height] ?? getPictureScale(format, true);
  return (
    VIDEO_KBPS *
    heightFactor *
    Math.sqrt(format.fps / DEFAULT_FORMAT.fps) *
    getQualitySizeFactors(platform)[format.quality]
  );
}

/** The factors of the encoder this system uses in the packaged app. */
function getQualitySizeFactors(platform: NodeJS.Platform): Record<MontageQuality, number> {
  if (platform === "darwin") return QUALITY_SIZE_FACTORS.videoToolbox;
  return platform === "linux" ? QUALITY_SIZE_FACTORS.openH264 : QUALITY_SIZE_FACTORS.unmeasured;
}
