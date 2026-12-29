/**
 * Controls the playhead of the montage player: where in the montage the playback stands, in ms from its start. It draws
 * nothing (the visible mark is `#playhead` of the viewer). The playhead runs by the time the controller is told
 * (`performance.now()` of the page), never by a media element: the originals are kept in step with it.
 * Pure, without a timer of its own; the player advances it at every frame (`montagePreviewPlayer.ts`).
 */
import type { MonotonicMs } from "@feldspur/core/time";

/**
 * Starts, stops and moves the playhead of a montage of a given length. The playhead stands at the start and is paused
 * until it is started.
 */
export class MontagePlayheadController {
  readonly #durationMs: number;
  #positionMontageMs = 0;
  #playbackRate = 1;
  /** The time the position was last brought up to; `null` while paused. */
  #advancedAtMonotonicMs: MonotonicMs | null = null;
  #isHeld = false;

  /** @param durationMs Length of the montage in ms; the playhead never leaves `0 … durationMs`. */
  constructor(durationMs: number) {
    this.#durationMs = Math.max(0, durationMs);
  }

  get durationMs(): number {
    return this.#durationMs;
  }

  /** Position in the montage in ms, as of the last `advanceTo`. */
  get positionMontageMs(): number {
    return this.#positionMontageMs;
  }

  get isPlaying(): boolean {
    return this.#advancedAtMonotonicMs !== null;
  }

  /** Whether it plays, but the playhead waits (`hold`). */
  get isHeld(): boolean {
    return this.#isHeld;
  }

  get playbackRate(): number {
    return this.#playbackRate;
  }

  /** Starts running from `nowMonotonicMs` on; nothing happens while it runs already. */
  start(nowMonotonicMs: MonotonicMs): void {
    this.#advancedAtMonotonicMs ??= nowMonotonicMs;
  }

  /** Brings the position up to `nowMonotonicMs` and stops there. */
  stop(nowMonotonicMs: MonotonicMs): void {
    this.advanceTo(nowMonotonicMs);
    this.#advancedAtMonotonicMs = null;
    this.#isHeld = false;
  }

  /** Lets the playhead wait where it is while the originals get ready; it counts as playing. Ends with `letGo`. */
  hold(): void {
    this.#isHeld = this.isPlaying;
  }

  /** Lets a waiting playhead run from `nowMonotonicMs` on. */
  letGo(nowMonotonicMs: MonotonicMs): void {
    this.advanceTo(nowMonotonicMs);
    this.#isHeld = false;
  }

  /** Moves the playhead a little, by `montageDurationMs`, so that it goes along with the sound; negative: back. */
  moveBy(montageDurationMs: number): void {
    this.#positionMontageMs = Math.min(this.#durationMs, Math.max(0, this.#positionMontageMs + montageDurationMs));
  }

  /**
   * Brings the position up to `nowMonotonicMs`: the time passed since the last call, times the playback rate. At the
   * end of the montage the playhead stops by itself (`isPlaying`).
   */
  advanceTo(nowMonotonicMs: MonotonicMs): void {
    if (this.#advancedAtMonotonicMs === null) return;
    if (this.#isHeld) {
      this.#advancedAtMonotonicMs = nowMonotonicMs;
      return;
    }
    const passedDurationMs = Math.max(0, nowMonotonicMs - this.#advancedAtMonotonicMs);
    this.#positionMontageMs = Math.min(
      this.#durationMs,
      this.#positionMontageMs + passedDurationMs * this.#playbackRate,
    );
    this.#advancedAtMonotonicMs = this.#positionMontageMs < this.#durationMs ? nowMonotonicMs : null;
  }

  /**
   * Jumps to a position; outside the montage it lands at its start or end. Running goes on from there at
   * `nowMonotonicMs`.
   */
  seekTo(montageMs: number, nowMonotonicMs: MonotonicMs): void {
    if (this.#advancedAtMonotonicMs !== null) this.#advancedAtMonotonicMs = nowMonotonicMs;
    this.#positionMontageMs = Math.min(this.#durationMs, Math.max(0, montageMs));
  }

  /**
   * Changes the speed from `nowMonotonicMs` on (1 is real time); what ran until then counts at the old speed.
   */
  setPlaybackRate(playbackRate: number, nowMonotonicMs: MonotonicMs): void {
    this.advanceTo(nowMonotonicMs);
    this.#playbackRate = playbackRate;
  }
}
