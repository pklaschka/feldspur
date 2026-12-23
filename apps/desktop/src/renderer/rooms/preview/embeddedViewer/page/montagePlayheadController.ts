/**
 * Controls the playhead of the montage player: where in the montage the playback stands, in ms from its start. It draws
 * nothing (the visible mark is `#playhead` of the viewer). The playhead runs by the time the controller is told
 * (`performance.now()` of the page), never by a media element: the originals are kept in step with it.
 * Pure, without a timer of its own; the player advances it at every frame (`montagePreviewPlayer.ts`).
 */

/**
 * Starts, stops and moves the playhead of a montage of a given length. The playhead stands at the start and is paused
 * until it is started.
 */
export class MontagePlayheadController {
  readonly #durationMs: number;
  #positionMontageMs = 0;
  #playbackRate = 1;
  /** The time the position was last brought up to; `null` while paused. */
  #advancedAtMs: number | null = null;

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
    return this.#advancedAtMs !== null;
  }

  get playbackRate(): number {
    return this.#playbackRate;
  }

  /** Starts running from `nowMs` on; nothing happens while it runs already. */
  start(nowMs: number): void {
    this.#advancedAtMs ??= nowMs;
  }

  /** Brings the position up to `nowMs` and stops there. */
  stop(nowMs: number): void {
    this.advanceTo(nowMs);
    this.#advancedAtMs = null;
  }

  /**
   * Brings the position up to `nowMs`: the time passed since the last call, times the playback rate.
   *
   * @returns Whether the playhead reached the end of the montage with this step; it then stands at the end, paused.
   */
  advanceTo(nowMs: number): boolean {
    if (this.#advancedAtMs === null) return false;
    const passedDurationMs = Math.max(0, nowMs - this.#advancedAtMs);
    this.#positionMontageMs = Math.min(
      this.#durationMs,
      this.#positionMontageMs + passedDurationMs * this.#playbackRate,
    );
    this.#advancedAtMs = nowMs;
    if (this.#positionMontageMs < this.#durationMs) return false;
    this.#advancedAtMs = null;
    return true;
  }

  /** Jumps to a position; outside the montage it lands at its start or end. Running goes on from there. */
  seekTo(montageMs: number): void {
    this.#positionMontageMs = Math.min(this.#durationMs, Math.max(0, montageMs));
  }

  /**
   * Changes the speed from `nowMs` on (1 is real time); what ran until then counts at the old speed.
   */
  setPlaybackRate(playbackRate: number, nowMs: number): void {
    this.advanceTo(nowMs);
    this.#playbackRate = playbackRate;
  }
}
