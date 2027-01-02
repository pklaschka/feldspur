import { type DriftCorrection, getCorrectedPlaybackRate, seekMediaElement } from "../sound/index.ts";

/** Where a silent video should be. */
export interface SilentVideoTarget {
  /** Point in the file, in seconds. */
  positionMediaSeconds: number;
  /** Whether what it follows is playing. */
  isPlaying: boolean;
  /** The tempo of what it follows; 1 is real time. */
  playbackRate: number;
}

/**
 * A silent picture further than this from where the playback puts it jumps to that point. That is far wider than for a
 * sound (`MAX_SOUND_DRIFT_SECONDS`), although one sees lips and sound apart well before: a jump in a large video takes
 * long and would lead to the next one. Below it, the tempo brings the picture back in step.
 */
const MAX_SILENT_VIDEO_DRIFT_SECONDS = 0.25;

/** The correction of a silent picture: one frame is close enough, and its change of tempo cannot be heard. */
const SILENT_VIDEO_CORRECTION = {
  toleratedDriftSeconds: 0.04,
  correctedDriftSeconds: 0.01,
  maxTempoChangeFraction: 0.15,
} as const satisfies DriftCorrection;

/**
 * Keeps a silent `<video>` in step with a playback whose sound comes from elsewhere: plays or pauses it, runs it
 * slightly faster or slower while it is a little off, and moves it to the right point when it is further off. Call it
 * at every report of that playback; it sets the tempo of the video.
 */
export function keepSilentVideoInStep(
  video: HTMLVideoElement,
  { positionMediaSeconds, isPlaying, playbackRate }: SilentVideoTarget,
): void {
  const driftSeconds = video.currentTime - positionMediaSeconds;
  const isFarOff = Math.abs(driftSeconds) > MAX_SILENT_VIDEO_DRIFT_SECONDS;
  if (isFarOff) seekMediaElement(video, positionMediaSeconds);
  const isCorrectable = isPlaying && !isFarOff && !video.paused;
  const correctedPlaybackRate = isCorrectable
    ? getCorrectedPlaybackRate(
        { driftSeconds, chosenPlaybackRate: playbackRate, currentPlaybackRate: video.playbackRate },
        SILENT_VIDEO_CORRECTION,
      )
    : playbackRate;
  if (video.playbackRate !== correctedPlaybackRate) video.playbackRate = correctedPlaybackRate;
  if (!isPlaying) {
    if (!video.paused) video.pause();
    return;
  }
  // A video that cannot play (missing original, unknown format) simply stays on its frame; the room says why. One that
  // ended (its file a little shorter than what it follows) stays on its last frame: `play()` would start it over.
  if (video.paused && !video.ended) video.play().catch(() => {});
}
