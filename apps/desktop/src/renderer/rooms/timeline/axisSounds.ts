/**
 * The sounds of the time axis: every recording under the playhead is heard at the matching point of its file, all of
 * them in step. Together they start after a short warm-up (`JointStart`); a recording the playhead reaches later is
 * loaded in time and comes in right then. No React in here; `usePlayer` moves the playhead and asks frame by frame.
 */
import { SECOND_DURATION_MS, toMilliseconds, type PlainDateTimeMs } from "@feldspur/core/time";
import { findRecordingsAt, releaseSound, type PlayableRecording, type Sound } from "../../session/index.ts";
import {
  CuedMedia,
  JointStart,
  LeadingMedia,
  StartLatency,
  type CuableMediaElement,
} from "../../session/mediaSync/index.ts";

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

/** A recording is loaded this long before the playhead reaches it. */
const PREPARATION_DURATION_MS = toMilliseconds({ seconds: 5 });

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
   * and start together. Until `advanceStart` says so, the playhead waits there.
   */
  startAt(recordings: readonly PlayableRecording[], positionPlainDateTimeMs: PlainDateTimeMs, nowMs: number): void {
    this.#keepOnly(findRecordingsNear(recordings, positionPlainDateTimeMs));
    for (const cuedSound of this.#cuedSounds.values()) cuedSound.stop();
    this.#startingRecordings = findRecordingsAt(recordings, positionPlainDateTimeMs);
    const startingSounds = this.#startingRecordings.map((recording) =>
      this.#cue(recording, getMediaSeconds(recording, positionPlainDateTimeMs), nowMs),
    );
    this.#jointStart = new JointStart(startingSounds, AXIS_PLAYBACK_RATE, nowMs);
  }

  /**
   * Goes on with the warm-up.
   *
   * @returns Where the playhead begins to run: at the point the first sound has reached by now, or at the starting
   *   point when none is heard. `null` while it still waits.
   */
  advanceStart(startPlainDateTimeMs: PlainDateTimeMs, nowMs: number): PlainDateTimeMs | null {
    if (this.#jointStart && !this.#jointStart.advance(nowMs)) return null;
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
  follow(recordings: readonly PlayableRecording[], positionPlainDateTimeMs: PlainDateTimeMs, nowMs: number): number {
    const nearRecordings = findRecordingsNear(recordings, positionPlainDateTimeMs);
    this.#keepOnly(nearRecordings);
    const followingSounds = nearRecordings.map((recording) => {
      const mediaSeconds = getMediaSeconds(recording, positionPlainDateTimeMs);
      const cuedMedia = this.#cuedSounds.get(recording.sourceId) ?? this.#cue(recording, mediaSeconds, nowMs);
      return { cuedMedia, mediaSeconds };
    });
    return this.#leadingSound.follow(followingSounds, AXIS_PLAYBACK_RATE, nowMs) * SECOND_DURATION_MS;
  }

  /** Stops all sounds and lets go of their files. */
  stop(): void {
    this.#keepOnly([]);
    this.#jointStart = null;
  }

  /** Cues the sound of a recording at a point of its file, at its beginning when the playhead is still before it. */
  #cue(recording: PlayableRecording, mediaSeconds: number, nowMs: number): CuedMedia<PlayerSound> {
    const cuedSound =
      this.#cuedSounds.get(recording.sourceId) ??
      new CuedMedia(this.#options.createSound(recording), this.#startLatency);
    this.#cuedSounds.set(recording.sourceId, cuedSound);
    cuedSound.cueAt(Math.max(0, mediaSeconds), nowMs);
    return cuedSound;
  }

  /**
   * Stops and forgets every sound but those of the given recordings. Chromium holds only a limited number of players.
   */
  #keepOnly(recordings: readonly PlayableRecording[]): void {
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

/** The recordings under the playhead and those it reaches soon. */
function findRecordingsNear(
  recordings: readonly PlayableRecording[],
  positionPlainDateTimeMs: PlainDateTimeMs,
): PlayableRecording[] {
  return recordings.filter(
    (recording) =>
      positionPlainDateTimeMs >= recording.startPlainDateTimeMs - PREPARATION_DURATION_MS &&
      positionPlainDateTimeMs < recording.endPlainDateTimeMs,
  );
}

/** Where in the file of a recording the playhead stands, in seconds; negative before the recording begins. */
function getMediaSeconds(recording: PlayableRecording, positionPlainDateTimeMs: PlainDateTimeMs): number {
  return (positionPlainDateTimeMs - recording.startPlainDateTimeMs) / SECOND_DURATION_MS;
}
