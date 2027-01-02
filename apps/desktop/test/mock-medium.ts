/** A media element that plays by the test's clock, for tests of recordings that run in step. */
import type { AxisSound } from "../src/renderer/rooms/timeline/playback/axisSounds.ts";

/** What a `MockMedium` is like; what is missing behaves as in a small file on a fast drive. */
export interface MockMediumOptions {
  /** How long it takes until it can play on after a jump, in ms. */
  loadDurationMs?: number;
  /** How long after `play()` its sound begins, in ms. */
  startLatencyMs?: number;
  /** Length of its file, in seconds. */
  durationSeconds?: number;
}

/** How far a running element falls back when it begins to preserve its pitch at another tempo, as Chromium does. */
const PITCH_PRESERVING_SECONDS = 0.02;

/** `HTMLMediaElement.HAVE_METADATA` and `HAVE_ENOUGH_DATA`, written out because the tests run without a browser. */
const READY_STATE = { metadata: 1, enoughData: 4 } as const;

/**
 * Plays as an audio element does as far as `CuedMedia` can tell: it loads after every jump, starts a moment after
 * `play()`, and ends with its file. Time passes only through `pass`.
 */
export class MockMedium implements AxisSound {
  readonly #options: Required<MockMediumOptions>;
  #currentTime = 0;
  #loadingDurationMs: number;
  #startingDurationMs = 0;
  error: MediaError | null = null;
  paused = true;
  preservesPitch = true;
  #playbackRate = 1;
  hasFile = true;
  /** How often it was sent to another point of its file. */
  jumpCount = 0;
  playCount = 0;

  constructor(options: MockMediumOptions = {}) {
    this.#options = { loadDurationMs: 0, startLatencyMs: 0, durationSeconds: 3600, ...options };
    this.#loadingDurationMs = this.#options.loadDurationMs;
  }

  get currentTime(): number {
    return this.#currentTime;
  }

  set currentTime(mediaSeconds: number) {
    this.jumpCount += 1;
    this.#currentTime = Math.min(mediaSeconds, this.#options.durationSeconds);
    this.#loadingDurationMs = this.#options.loadDurationMs;
  }

  get playbackRate(): number {
    return this.#playbackRate;
  }

  set playbackRate(playbackRate: number) {
    const beginsToPreservePitch = this.preservesPitch && this.#playbackRate === 1 && playbackRate !== 1;
    if (beginsToPreservePitch && !this.paused) this.#currentTime -= PITCH_PRESERVING_SECONDS;
    this.#playbackRate = playbackRate;
  }

  get ended(): boolean {
    return this.#currentTime >= this.#options.durationSeconds;
  }

  get readyState(): number {
    return this.#loadingDurationMs > 0 ? READY_STATE.metadata : READY_STATE.enoughData;
  }

  get seeking(): boolean {
    return this.#loadingDurationMs > 0;
  }

  play = async (): Promise<void> => {
    this.playCount += 1;
    this.paused = false;
    this.#startingDurationMs = this.#options.startLatencyMs;
  };

  pause = (): void => {
    this.paused = true;
  };

  removeAttribute = (): void => {
    this.hasFile = false;
  };

  load = (): void => {};

  /** The file stalls: for this long there is nothing to play. */
  stall(durationMs: number): void {
    this.#loadingDurationMs = durationMs;
  }

  /** Its sound was held up, or ran ahead, by this many seconds, without a jump. */
  shiftBy(seconds: number): void {
    this.#currentTime += seconds;
  }

  /** Lets time pass. */
  pass(durationMs: number): void {
    const loadedDurationMs = this.#takeFrom(durationMs, this.#loadingDurationMs);
    this.#loadingDurationMs -= durationMs - loadedDurationMs;
    if (this.paused) return;
    const playedDurationMs = this.#takeFrom(loadedDurationMs, this.#startingDurationMs);
    this.#startingDurationMs -= loadedDurationMs - playedDurationMs;
    this.#currentTime = Math.min(
      this.#options.durationSeconds,
      this.#currentTime + (playedDurationMs / 1000) * this.playbackRate,
    );
    if (this.ended) this.paused = true;
  }

  /** What is left of a time after waiting took its part. */
  #takeFrom(durationMs: number, waitingDurationMs: number): number {
    return Math.max(0, durationMs - waitingDurationMs);
  }
}
