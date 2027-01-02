/**
 * One media element that joins a playhead on time. It is cued first: paused, at the point of its file where it is to
 * come in, with the file loaded. It starts when the playhead gets there, and from then on its tempo keeps it in step.
 * One that is too far off (its file stalled, say) is cued again a little ahead of the playhead and comes back in on
 * time, instead of jumping to the playhead and arriving late by however long the jump took.
 */
import { SECOND_DURATION_MS, toMilliseconds, type MonotonicMs } from "@feldspur/core/time";
import { getCorrectedPlaybackRate, MAX_SOUND_DRIFT_SECONDS, SOUND_CORRECTION } from "./driftCorrection.ts";
import { seekMediaElement } from "./seekMediaElement.ts";

/** What is needed of a media element. `HTMLAudioElement` and `HTMLVideoElement` fit; a test hands in its own. */
export type CuableMediaElement = Pick<
  HTMLMediaElement,
  | "currentTime"
  | "ended"
  | "error"
  | "pause"
  | "paused"
  | "play"
  | "playbackRate"
  | "preservesPitch"
  | "readyState"
  | "seeking"
>;

/** Where a media element should be, as its playhead says. */
export interface MediaTarget {
  /** Point in the file, in seconds; negative before the playhead reaches the file. */
  mediaSeconds: number;
  /** The tempo someone chose for the playback; 1 is real time. */
  playbackRate: number;
  /** The time now, by `performance.now()`. */
  nowMonotonicMs: MonotonicMs;
}

/** What a cued media element does, each from its cue on. */
const CUE_STATUSES = {
  /** Is paused at its point and waits for the playhead. */
  waiting: "waits for the playhead",
  /** `play()` was called, but nothing has been heard yet. */
  starting: "was started",
  /** Its position moves. */
  running: "runs",
  /** Ended, or was paused from outside; stays silent until it is cued again. */
  stopped: "stays silent",
} as const satisfies Record<string, string>;
type CueStatus = keyof typeof CUE_STATUSES;

/** `HTMLMediaElement.HAVE_FUTURE_DATA`: enough is loaded to play on from here. */
const READY_STATE_FUTURE_DATA = 3;

/** An element cued again while the playback runs waits at least this far ahead of the playhead, in seconds. */
const MIN_CUE_LEAD_SECONDS = 0.25;
/** … and at most this far: a drive that had to wake up says nothing about the next time. */
const MAX_CUE_LEAD_SECONDS = 2;
/** How much more time than the last loading took is allowed for the next one. */
const CUE_LEAD_MARGIN_FACTOR = 1.5;

/** A start this near is left to a timer: the next look at the playhead may come too late for it. */
const TIMED_START_DURATION_MS = toMilliseconds({ milliseconds: 200 });

/**
 * How far an element may be from the playhead, in seconds, as long as it has not been in step since its start: twice as
 * much as later on. How long a start takes varies, and cueing again would stop a picture for a quarter of a second right
 * after it began; the tempo makes up for this much in a few seconds without a stop.
 */
const MAX_START_DRIFT_SECONDS = 2 * MAX_SOUND_DRIFT_SECONDS;

/** What the time from `play()` to the first sound is taken for until it has been measured, in seconds. */
const ASSUMED_START_LATENCY_SECONDS = 0.04;
/** A start that took longer than this was held up by something else; the next one is not called that early. */
const MAX_START_LATENCY_SECONDS = 0.2;

/** A media element with its cue. Whoever wraps an element in it leaves `play`, `pause` and its position to it. */
export class CuedMedia<MediaElement extends CuableMediaElement = CuableMediaElement> {
  /** The element itself; its volume and its place on the page belong to whoever made it. */
  readonly mediaElement: MediaElement;
  readonly #startLatency: StartLatency;
  #status: CueStatus = "stopped";
  #cuedMediaSeconds = 0;
  #cuedAtMonotonicMs = 0;
  #startedAtMonotonicMs = 0;
  /** Whether the file was loaded when `play()` was called; if not, the start also took the time the file needed. */
  #wasLoadedAtStart = false;
  /** Whether it has been in step with the playhead since it was started. */
  #wasInStep = false;
  /** How long the last cue took to load, in seconds; `null` while that is still being waited for. */
  #lastLoadSeconds: number | null = null;
  #startTimer: ReturnType<typeof setTimeout> | null = null;

  constructor(mediaElement: MediaElement, startLatency: StartLatency) {
    this.mediaElement = mediaElement;
    this.#startLatency = startLatency;
  }

  /** Whether its position moves: it is heard. */
  get isRunning(): boolean {
    return this.#status === "running";
  }

  /** Whether it could play on from its cue at once. */
  get isLoaded(): boolean {
    return this.mediaElement.readyState >= READY_STATE_FUTURE_DATA && !this.mediaElement.seeking;
  }

  /** Whether nothing is to be waited for: its file cannot be played, or it is over before the cue. */
  get isUnplayable(): boolean {
    return this.mediaElement.error !== null || this.mediaElement.ended;
  }

  /**
   * Whether the element is stopped and `cueAt` has to be called to play it from `mediaSeconds` on. False when that
   * would be no use, because its file is broken or ends before `mediaSeconds`.
   *
   * @param mediaSeconds Point in the file, in seconds.
   */
  needsCueAt(mediaSeconds: number): boolean {
    const { currentTime, ended, error } = this.mediaElement;
    const isOver = ended && mediaSeconds >= currentTime;
    return this.#status === "stopped" && error === null && !isOver;
  }

  /** Stops the element and puts it at a point of its file, in seconds, where it waits. */
  cueAt(mediaSeconds: number, nowMonotonicMs: MonotonicMs): void {
    this.stop();
    this.#status = "waiting";
    this.#cuedMediaSeconds = mediaSeconds;
    this.#cuedAtMonotonicMs = nowMonotonicMs;
    this.#lastLoadSeconds = null;
    if (this.mediaElement.currentTime !== mediaSeconds) seekMediaElement(this.mediaElement, mediaSeconds);
  }

  /** Starts it from its cue now, loaded or not. */
  start(playbackRate: number): void {
    this.#clearStartTimer();
    this.#status = "starting";
    this.#wasInStep = false;
    this.#startedAtMonotonicMs = performance.now();
    this.#wasLoadedAtStart = this.isLoaded;
    this.mediaElement.preservesPitch = true;
    this.mediaElement.playbackRate = playbackRate;
    // Rejected when the file cannot play, and when the element is stopped again before it sounds: both leave it silent.
    this.mediaElement.play().catch(() => undefined);
  }

  /** Stops it; it stays silent until it is cued again. */
  stop(): void {
    this.#clearStartTimer();
    this.#status = "stopped";
    if (!this.mediaElement.paused) this.mediaElement.pause();
  }

  /**
   * Once a started element is heard, counts it as running and measures how long the start took. A start that had to
   * wait for the file is not measured: the next element would start that much too early.
   */
  updateStartStatus(nowMonotonicMs: MonotonicMs): void {
    const playedSeconds = this.mediaElement.currentTime - this.#cuedMediaSeconds;
    if (this.#status !== "starting" || playedSeconds <= 0) return;
    this.#status = "running";
    if (!this.#wasLoadedAtStart) return;
    const passedSeconds = (nowMonotonicMs - this.#startedAtMonotonicMs) / SECOND_DURATION_MS;
    this.#startLatency.addMeasurement(passedSeconds - playedSeconds / this.mediaElement.playbackRate);
  }

  /**
   * Keeps it in step with the playhead while that runs: starts it on time, corrects its tempo, cues it again when it is
   * too far off (what `update` means: `index.ts`).
   */
  update(mediaTarget: MediaTarget): void {
    if (this.isUnplayable) return;
    this.updateStartStatus(mediaTarget.nowMonotonicMs);
    if (this.#status === "waiting") this.#startOnTime(mediaTarget);
    else if (this.#status === "starting") this.#giveUpLateStart(mediaTarget);
    else if (this.#status === "running") this.#correctDrift(mediaTarget);
  }

  #startOnTime(mediaTarget: MediaTarget): void {
    if (!this.isLoaded) return;
    this.#lastLoadSeconds ??= (mediaTarget.nowMonotonicMs - this.#cuedAtMonotonicMs) / SECOND_DURATION_MS;
    const { mediaSeconds, playbackRate } = mediaTarget;
    const secondsUntilDue = (this.#cuedMediaSeconds - mediaSeconds) / playbackRate;
    if (secondsUntilDue < -MAX_SOUND_DRIFT_SECONDS) {
      this.#cueAhead(mediaTarget);
      return;
    }
    const startDelayMs = (secondsUntilDue - this.#startLatency.seconds) * SECOND_DURATION_MS;
    this.#clearStartTimer();
    if (startDelayMs <= 0) this.start(playbackRate);
    else if (startDelayMs <= TIMED_START_DURATION_MS)
      this.#startTimer = setTimeout(() => this.start(playbackRate), startDelayMs);
  }

  /**
   * `play()` waits for the file, and once it is too late what then comes would be late as well: the element waits at a
   * point ahead instead. Not before that, because a file may count as not loaded for a moment as it starts.
   */
  #giveUpLateStart(mediaTarget: MediaTarget): void {
    const lateSeconds = (mediaTarget.mediaSeconds - this.#cuedMediaSeconds) / mediaTarget.playbackRate;
    if (!this.isLoaded && lateSeconds > MAX_START_DRIFT_SECONDS) this.#cueAhead(mediaTarget);
  }

  /**
   * Brings a running element that has drifted back in step: by its tempo, or by cueing it again when it is too far off.
   */
  #correctDrift(mediaTarget: MediaTarget): void {
    const { mediaElement } = this;
    if (mediaElement.paused) {
      this.#status = "stopped";
      return;
    }
    const driftSeconds = mediaElement.currentTime - mediaTarget.mediaSeconds;
    const chosenPlaybackRate = mediaTarget.playbackRate;
    const perceivedDriftSeconds = Math.abs(driftSeconds) / chosenPlaybackRate;
    if (perceivedDriftSeconds <= SOUND_CORRECTION.toleratedDriftSeconds) this.#wasInStep = true;
    if (perceivedDriftSeconds > (this.#wasInStep ? MAX_SOUND_DRIFT_SECONDS : MAX_START_DRIFT_SECONDS)) {
      this.#cueAhead(mediaTarget);
      return;
    }
    const correctedPlaybackRate = getCorrectedPlaybackRate(
      { driftSeconds, chosenPlaybackRate, currentPlaybackRate: mediaElement.playbackRate },
      SOUND_CORRECTION,
    );
    if (mediaElement.playbackRate === correctedPlaybackRate) return;
    mediaElement.preservesPitch = shouldPreservePitch(chosenPlaybackRate, correctedPlaybackRate);
    mediaElement.playbackRate = correctedPlaybackRate;
  }

  /** Cues it again, as far ahead of the playhead as its file will probably take to load. */
  #cueAhead({ mediaSeconds, playbackRate, nowMonotonicMs }: MediaTarget): void {
    const expectedLoadSeconds = (this.#lastLoadSeconds ?? 0) * CUE_LEAD_MARGIN_FACTOR;
    const cueLeadSeconds = Math.min(MAX_CUE_LEAD_SECONDS, Math.max(MIN_CUE_LEAD_SECONDS, expectedLoadSeconds));
    this.cueAt(Math.max(0, mediaSeconds + cueLeadSeconds * playbackRate), nowMonotonicMs);
  }

  #clearStartTimer(): void {
    if (this.#startTimer !== null) clearTimeout(this.#startTimer);
    this.#startTimer = null;
  }
}

/**
 * How long a media element takes from `play()` to its first sound, as last measured. Shared by all elements of one
 * playback, because it depends on the computer, not on the file: `play()` is called that much before the sound is due.
 */
export class StartLatency {
  #seconds: number;

  /** @param assumedSeconds What it is taken for until the first measurement, in seconds. */
  constructor(assumedSeconds: number = ASSUMED_START_LATENCY_SECONDS) {
    this.#seconds = assumedSeconds;
  }

  get seconds(): number {
    return this.#seconds;
  }

  /** Adds how long a start has just taken; the latest measurement replaces the one before. */
  addMeasurement(measuredSeconds: number): void {
    this.#seconds = Math.min(MAX_START_LATENCY_SECONDS, Math.max(0, measuredSeconds));
  }
}

/**
 * Whether an element is to keep its pitch at a corrected tempo. At real time it is not: Chromium falls back by about
 * 20 ms when it begins to preserve the pitch, more than most of the drifts that are to be corrected, and without it a
 * change of a few percent for a few seconds is hardly audible. At any other chosen tempo it preserves the pitch already.
 *
 * @example
 * shouldPreservePitch(1, 1.02) // false: a correction at real time
 * shouldPreservePitch(1, 1) // true: no correction
 * shouldPreservePitch(1.5, 1.53) // true: a correction at a tempo that is not real time
 */
function shouldPreservePitch(chosenPlaybackRate: number, correctedPlaybackRate: number): boolean {
  return chosenPlaybackRate !== 1 || correctedPlaybackRate === 1;
}
