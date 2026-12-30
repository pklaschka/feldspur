/**
 * Which of the media elements that run together sets the pace. The clock of the page and the clock of the sound card do
 * not run quite alike, and a busy computer may hold up all sounds at once. Were every element corrected towards the
 * clock then, each on its own, they would get out of step with one another for no reason. So one of them leads: it is
 * left alone, the others are kept in step with it, and the playhead goes along.
 */
import type { MonotonicMs } from "@feldspur/core/time";
import type { CuedMedia } from "./cuedMedia.ts";
import { MAX_SOUND_DRIFT_SECONDS } from "./driftCorrection.ts";

/** An element, and where in its file the playhead stands, in seconds. */
export interface FollowingMedia {
  cuedMedia: CuedMedia;
  mediaSeconds: number;
}

/**
 * An element further from the playhead than this does not lead: it is not a busy computer that held up its sound, but
 * the recording was moved on the time axis, say. Then the element follows the playhead.
 */
const MAX_LEADING_DISTANCE_SECONDS = 0.5;

/**
 * How much of its distance to the leading sound the playhead makes up for at each look: so little that its mark glides.
 */
const PLAYHEAD_CORRECTION_FRACTION = 0.1;

/** Some media elements that run together with one playhead, and which of them leads. */
export class LeadingMedia {
  #leadingMedia: CuedMedia | null = null;

  /**
   * Brings all elements in step with the one that leads. The one that led before goes on leading as long as it is
   * near the playhead; else the one nearest to the playhead takes over, so a file that stalls does not hold up the
   * rest.
   *
   * @returns By how many seconds to move the playhead on so that it goes along with the sound; 0 while none is heard.
   */
  update(followingMedia: readonly FollowingMedia[], playbackRate: number, nowMonotonicMs: MonotonicMs): number {
    const leadSeconds = this.#findLeadSeconds(followingMedia, playbackRate, nowMonotonicMs);
    for (const { cuedMedia, mediaSeconds } of followingMedia)
      cuedMedia.update({ mediaSeconds: mediaSeconds + leadSeconds, playbackRate, nowMonotonicMs });
    const isPlayheadFarOff = Math.abs(leadSeconds) / playbackRate > MAX_SOUND_DRIFT_SECONDS;
    return isPlayheadFarOff ? leadSeconds : leadSeconds * PLAYHEAD_CORRECTION_FRACTION;
  }

  /** How far the leading element is ahead of the playhead, in seconds of its file; 0 without one. */
  #findLeadSeconds(
    followingMedia: readonly FollowingMedia[],
    playbackRate: number,
    nowMonotonicMs: MonotonicMs,
  ): number {
    for (const { cuedMedia } of followingMedia) cuedMedia.updateStartStatus(nowMonotonicMs);
    const runningMedia = followingMedia
      .filter(({ cuedMedia }) => cuedMedia.isRunning && cuedMedia.isLoaded && !cuedMedia.mediaElement.paused)
      .map(({ cuedMedia, mediaSeconds }) => ({
        cuedMedia,
        aheadSeconds: cuedMedia.mediaElement.currentTime - mediaSeconds,
      }))
      .filter(({ aheadSeconds }) => Math.abs(aheadSeconds) / playbackRate <= MAX_LEADING_DISTANCE_SECONDS)
      .toSorted((a, b) => Math.abs(a.aheadSeconds) - Math.abs(b.aheadSeconds));
    const mediaLeadingSoFar = runningMedia.find(({ cuedMedia }) => cuedMedia === this.#leadingMedia);
    const isStillNear =
      mediaLeadingSoFar && Math.abs(mediaLeadingSoFar.aheadSeconds) / playbackRate <= MAX_SOUND_DRIFT_SECONDS;
    const nextLeadingMedia = isStillNear ? mediaLeadingSoFar : runningMedia[0];
    this.#leadingMedia = nextLeadingMedia?.cuedMedia ?? null;
    return nextLeadingMedia?.aheadSeconds ?? 0;
  }
}
