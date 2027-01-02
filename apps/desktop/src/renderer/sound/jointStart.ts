/**
 * The warm-up before several cued media elements start together: none begins before all can play on, and the playhead
 * waits until they are heard. That takes a moment after “Abspielen”, but then all of them begin as one. What begins
 * shortly after them is loaded in the same time, so the playhead does not have to wait again.
 */
import { toMilliseconds, type MonotonicMs } from "@feldspur/core/time";
import type { CuedMedia } from "./cuedMedia.ts";

/**
 * The playhead waits at most this long after “Abspielen”. A file that needs longer comes in later (`CuedMedia.update`),
 * so a slow or broken one holds up nothing.
 */
const MAX_WARM_UP_DURATION_MS = toMilliseconds({ milliseconds: 500 });

/** The start of some cued media elements together, from the cue to the first sound. */
export class JointStart {
  readonly #cuedMedia: readonly CuedMedia[];
  readonly #upcomingMedia: readonly CuedMedia[];
  readonly #playbackRate: number;
  readonly #endsAtMonotonicMs: MonotonicMs;
  #hasStarted = false;

  /**
   * @param cuedMedia The elements to start, each at its cue. One alone starts at once: there is nothing to be in step
   *   with.
   * @param nowMonotonicMs The time now (`performance.now()`); the warm-up counts from here.
   * @param upcomingMedia Elements that the playhead reaches shortly after, each at its cue: they are waited for until
   *   they are loaded, but not started.
   */
  constructor(
    cuedMedia: readonly CuedMedia[],
    playbackRate: number,
    nowMonotonicMs: MonotonicMs,
    upcomingMedia: readonly CuedMedia[] = [],
  ) {
    this.#cuedMedia = cuedMedia;
    this.#upcomingMedia = upcomingMedia;
    this.#playbackRate = playbackRate;
    this.#endsAtMonotonicMs = nowMonotonicMs + MAX_WARM_UP_DURATION_MS;
    if (cuedMedia.length === 1 && upcomingMedia.length === 0) this.#startAll(cuedMedia);
  }

  /**
   * Called every frame during the warm-up. Starts the elements together once all of them are loaded (or the longest
   * wait is over) and checks whether they are heard yet.
   *
   * @returns Whether the warm-up is over and the playhead may run.
   */
  update(nowMonotonicMs: MonotonicMs): boolean {
    const isTimeUp = nowMonotonicMs >= this.#endsAtMonotonicMs;
    const playableMedia = this.#cuedMedia.filter((cuedMedia) => !cuedMedia.isUnplayable);
    if (!this.#hasStarted) {
      const loadedMedia = playableMedia.filter((cuedMedia) => cuedMedia.isLoaded);
      const isAllLoaded =
        loadedMedia.length === playableMedia.length &&
        this.#upcomingMedia.every((cuedMedia) => cuedMedia.isLoaded || cuedMedia.isUnplayable);
      if (!isAllLoaded && !isTimeUp) return false;
      this.#startAll(loadedMedia);
    }
    for (const cuedMedia of playableMedia) cuedMedia.updateStartStatus(nowMonotonicMs);
    return isTimeUp || playableMedia.every((cuedMedia) => cuedMedia.isRunning);
  }

  #startAll(cuedMedia: readonly CuedMedia[]): void {
    this.#hasStarted = true;
    for (const media of cuedMedia) media.start(this.#playbackRate);
  }
}
