/**
 * The sounds of the time axis: every recording under the playhead is heard at the matching point of its file, all of
 * them in step. Together they start after a short warm-up (`JointStart`); a recording the playhead reaches later is
 * loaded in time and comes in right then. No React in here; `usePlayer` moves the playhead and asks frame by frame.
 */
import { type MonotonicMs, type PlainDateTimeMs, SECOND_DURATION_MS } from "@feldspur/core/time";
import {
  findRecordingsAt,
  findRecordingsNear,
  getMediaSecondsAt,
  type PlayableRecording,
} from "../../../model/index.ts";
import { releaseSound, type Sound } from "../../../session/index.ts";
import { type CuableMediaElement, CuedMedia, JointStart, LeadingMedia, StartLatency } from "../../../sound/index.ts";

/** What the axis needs of a media element. `HTMLAudioElement` fits; a test hands in its own. */
export type AxisSound = Sound & CuableMediaElement;

/** What `AxisSounds` is made from. */
export interface AxisSoundsOptions<PlayerSound extends AxisSound> {
  /** Makes the media element for a recording, which starts to load; called once while the playhead is near it. */
  createSound: (recording: PlayableRecording) => PlayerSound;
  /** Told every sound that was stopped and forgotten, for whoever holds more of it than its file. */
  onRelease: (sound: PlayerSound) => void;
}

/** The time axis plays in real time. */
export const AXIS_PLAYBACK_RATE = 1;

/** The sounds from “Abspielen” to “Anhalten”, or until the axis stops playing. */
export class AxisSounds<PlayerSound extends AxisSound> {
  readonly #options: AxisSoundsOptions<PlayerSound>;
  readonly #startLatency = new StartLatency();
  readonly #leadingSound = new LeadingMedia();
  readonly #cuedSounds = new Map<string, CuedMedia<PlayerSound>>();
  #jointStart: JointStart | null = null;
  /** The recordings that start together, in the order of the session. */
  #startingRecordings: readonly PlayableRecording[] = [];

  constructor(options: AxisSoundsOptions<PlayerSound>) {
    this.#options = options;
  }

  /** The media element of a recording, while it sounds or is about to. */
  getSound(sourceId: string): PlayerSound | undefined {
    return this.#cuedSounds.get(sourceId)?.mediaElement;
  }

  /**
   * Begins the warm-up at a point of the axis: the recordings under it stop, go to the matching point of their files
   * and start together. Until `updateWarmUp` says so, the playhead waits there.
   */
  startAt(
    recordings: readonly PlayableRecording[],
    positionPlainDateTimeMs: PlainDateTimeMs,
    nowMonotonicMs: MonotonicMs,
  ): void {
    this.#releaseSoundsExcept(findRecordingsNear(recordings, positionPlainDateTimeMs));
    for (const cuedSound of this.#cuedSounds.values()) cuedSound.stop();
    this.#startingRecordings = findRecordingsAt(recordings, positionPlainDateTimeMs);
    const startingSounds = this.#startingRecordings.map((recording) =>
      this.#cue(recording, getMediaSecondsAt(recording, positionPlainDateTimeMs), nowMonotonicMs),
    );
    this.#jointStart = new JointStart(startingSounds, AXIS_PLAYBACK_RATE, nowMonotonicMs);
  }

  /**
   * Called every frame during the warm-up. Starts the sounds together once all of them are loaded (or the longest wait
   * is over) and checks whether they are heard yet.
   *
   * @returns `null` while the playhead still has to wait. After that, the point where it begins to run: where the first
   *   sound is by now, or the starting point if no sound is heard.
   */
  updateWarmUp(startPlainDateTimeMs: PlainDateTimeMs, nowMonotonicMs: MonotonicMs): PlainDateTimeMs | null {
    if (this.#jointStart && !this.#jointStart.update(nowMonotonicMs)) return null;
    this.#jointStart = null;
    for (const recording of this.#startingRecordings) {
      const cuedSound = this.#cuedSounds.get(recording.sourceId);
      if (cuedSound?.isRunning)
        return recording.startPlainDateTimeMs + cuedSound.mediaElement.currentTime * SECOND_DURATION_MS;
    }
    return startPlainDateTimeMs;
  }

  /**
   * Keeps the sounds in step with the running playhead: loads those it will reach soon, starts them on time, corrects
   * those that drift, and lets go of those it has left.
   *
   * @returns By how much to move the playhead on so that it goes along with the sound, in ms.
   */
  update(
    recordings: readonly PlayableRecording[],
    positionPlainDateTimeMs: PlainDateTimeMs,
    nowMonotonicMs: MonotonicMs,
  ): number {
    const nearRecordings = findRecordingsNear(recordings, positionPlainDateTimeMs);
    this.#releaseSoundsExcept(nearRecordings);
    const followingSounds = nearRecordings.map((recording) => {
      const mediaSeconds = getMediaSecondsAt(recording, positionPlainDateTimeMs);
      const cuedMedia = this.#cuedSounds.get(recording.sourceId) ?? this.#cue(recording, mediaSeconds, nowMonotonicMs);
      return { cuedMedia, mediaSeconds };
    });
    return this.#leadingSound.update(followingSounds, AXIS_PLAYBACK_RATE, nowMonotonicMs) * SECOND_DURATION_MS;
  }

  /** Stops all sounds and lets go of their files. */
  stop(): void {
    this.#releaseSoundsExcept([]);
    this.#jointStart = null;
  }

  /** Cues the sound of a recording at a point of its file, at its beginning when the playhead is still before it. */
  #cue(recording: PlayableRecording, mediaSeconds: number, nowMonotonicMs: MonotonicMs): CuedMedia<PlayerSound> {
    const cuedSound =
      this.#cuedSounds.get(recording.sourceId) ??
      new CuedMedia(this.#options.createSound(recording), this.#startLatency);
    this.#cuedSounds.set(recording.sourceId, cuedSound);
    cuedSound.cueAt(Math.max(0, mediaSeconds), nowMonotonicMs);
    return cuedSound;
  }

  /**
   * Stops and forgets every sound but those of the given recordings. Chromium holds only a limited number of players.
   */
  #releaseSoundsExcept(recordings: readonly PlayableRecording[]): void {
    const sourceIds = new Set(recordings.map((recording) => recording.sourceId));
    for (const [sourceId, cuedSound] of this.#cuedSounds) {
      if (sourceIds.has(sourceId)) continue;
      cuedSound.stop();
      releaseSound(cuedSound.mediaElement);
      this.#options.onRelease(cuedSound.mediaElement);
      this.#cuedSounds.delete(sourceId);
    }
  }
}
