import { MAX_DRIFT_SECONDS } from "./sounds.ts";

/** Where a silent video is to stand. */
export interface SilentVideoTarget {
  /** Point in the file, in seconds. */
  positionMediaSeconds: number;
  /** Whether what it follows is playing. */
  isPlaying: boolean;
}

/**
 * Keeps a silent `<video>` in step with a playback whose sound comes from elsewhere: puts it at the point where it has
 * drifted from it, and lets it run along or stand. Call it at every report of that playback.
 */
export function keepSilentVideoInStep(
  video: HTMLVideoElement,
  { positionMediaSeconds, isPlaying }: SilentVideoTarget,
): void {
  if (Math.abs(video.currentTime - positionMediaSeconds) > MAX_DRIFT_SECONDS) video.currentTime = positionMediaSeconds;
  if (!isPlaying) {
    if (!video.paused) video.pause();
    return;
  }
  // A video that cannot play (missing original, unknown format) simply stays on its frame; the room says why. One that
  // ended (its file a little shorter than what it follows) stays on its last frame: `play()` would start it over.
  if (video.paused && !video.ended) video.play().catch(() => {});
}
