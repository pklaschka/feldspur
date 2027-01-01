/**
 * The second player beside the open recording's own (`recordingMediaPlayer.ts`): it lends another recording's sound
 * (“Ton hören von”). Both start together after a short warm-up, and from then on the sound is kept in step with the
 * picture by its tempo, as the recordings of the time axis are (`sound`). No React in here. Tested
 * with the player it belongs to, in `apps/desktop/test/renderer/rooms/transcription/recording/room-transcription-recording-player.test.ts`.
 */
import type { MonotonicMs } from "@feldspur/core/time";
import type { AppliedVolume } from "@feldspur/core/volume";
import { findRecordingsNear, getMediaSecondsAt, type PlayableRecording } from "../../../model/index.ts";
import { releaseSound, type Sound } from "../../../session/index.ts";
import {
  type CuableMediaElement,
  CuedMedia,
  JointStart,
  type MediaTarget,
  StartLatency,
} from "../../../sound/index.ts";

/** What is needed of the media element that plays another recording's sound. */
export type AudioSourceSound = Sound & CuableMediaElement & Pick<HTMLMediaElement, "addEventListener">;

/** What an `AudioSourcePlayer` is made from. */
export interface AudioSourcePlayerOptions {
  /** Makes the media element for another recording's sound, loaded and with its volume applied. */
  createAudioSourceSound: (recording: PlayableRecording) => AudioSourceSound;
  /** Lets a sound be heard with the volume that applies to it (`applyVolume` of `sound`). */
  applyVolume: (audioSourceSound: AudioSourceSound, appliedVolume: AppliedVolume | null) => void;
  /** Takes a sound out of the audio graph as it goes (`releaseVolume` of `sound`). */
  releaseVolume: (audioSourceSound: AudioSourceSound) => void;
  /** Told the recording whose sound cannot be played. */
  onFailed: (sourceId: string) => void;
}

/** Where the picture stands that the sound goes with. */
export interface PicturePosition extends Pick<MediaTarget, "playbackRate" | "nowMonotonicMs"> {
  /** The moment of the time axis the picture shows. */
  positionPlainDateTimeMs: number;
}

/** The recording that lends its sound, with its media element. */
interface LentSound {
  sourceId: string;
  cuedSound: CuedMedia<AudioSourceSound>;
}

/**
 * Plays the sound of one other recording along with the open one. The picture leads: `update` says where it stands.
 * The sound keeps its file through a pause, so the next start does not have to load it again; `stop` lets go of it.
 */
export class AudioSourcePlayer {
  readonly #options: AudioSourcePlayerOptions;
  readonly #startLatency = new StartLatency();
  #lentSound: LentSound | null = null;
  #jointStart: JointStart | null = null;

  constructor(options: AudioSourcePlayerOptions) {
    this.#options = options;
  }

  /** Whether the picture waits for the sound, so that both start together. */
  get isWarmingUp(): boolean {
    return this.#jointStart !== null;
  }

  /**
   * Begins the warm-up before picture and sound start together. Until `updateWarmUp` says that it is over, the picture
   * stands where it is.
   *
   * @param mediaElement The media element of the open recording, at the point where it is to start; it is paused.
   */
  startWith(mediaElement: HTMLMediaElement, recording: PlayableRecording, picturePosition: PicturePosition): void {
    const { positionPlainDateTimeMs, playbackRate, nowMonotonicMs } = picturePosition;
    const cuedPicture = new CuedMedia(mediaElement, this.#startLatency);
    cuedPicture.cueAt(mediaElement.currentTime, nowMonotonicMs);
    const cuedSound = this.#getCuedSound(recording);
    cuedSound.cueAt(getMediaSecondsAt(recording, positionPlainDateTimeMs), nowMonotonicMs);
    this.#jointStart = new JointStart([cuedPicture, cuedSound], playbackRate, nowMonotonicMs);
  }

  /**
   * Called every frame during the warm-up (`isWarmingUp`), and ends it: starts picture and sound together once both are
   * loaded (or the longest wait is over) and checks whether they run yet.
   */
  updateWarmUp(nowMonotonicMs: MonotonicMs): void {
    if (this.#jointStart?.update(nowMonotonicMs)) this.#jointStart = null;
  }

  /**
   * Keeps the sound in step with the running picture. A recording that the picture reaches soon is loaded in time and
   * comes in right then; one that it has left falls silent.
   */
  update(recording: PlayableRecording, picturePosition: PicturePosition): void {
    const { positionPlainDateTimeMs, playbackRate, nowMonotonicMs } = picturePosition;
    if (findRecordingsNear([recording], positionPlainDateTimeMs).length === 0) {
      this.pause();
      return;
    }
    const mediaSeconds = getMediaSecondsAt(recording, positionPlainDateTimeMs);
    const cuedSound = this.#getCuedSound(recording);
    if (cuedSound.needsCueAt(mediaSeconds)) cuedSound.cueAt(Math.max(0, mediaSeconds), nowMonotonicMs);
    cuedSound.update({ mediaSeconds, playbackRate, nowMonotonicMs });
  }

  /** Takes over the volumes a new view of the session holds. */
  applyVolumes(recordings: readonly PlayableRecording[]): void {
    const lentSound = this.#lentSound;
    const recording = recordings.find(({ sourceId }) => sourceId === lentSound?.sourceId);
    if (lentSound && recording) this.#options.applyVolume(lentSound.cuedSound.mediaElement, recording.appliedVolume);
  }

  /** Silences the sound, also one that is still warming up; its file stays loaded. */
  pause(): void {
    this.#jointStart = null;
    this.#lentSound?.cuedSound.stop();
  }

  /** Silences the sound and lets go of its file. */
  stop(): void {
    this.pause();
    if (!this.#lentSound) return;
    const { mediaElement } = this.#lentSound.cuedSound;
    this.#lentSound = null;
    releaseSound(mediaElement);
    this.#options.releaseVolume(mediaElement);
  }

  /** The sound of a recording; another recording's sound goes for it. */
  #getCuedSound(recording: PlayableRecording): CuedMedia<AudioSourceSound> {
    const { sourceId } = recording;
    if (this.#lentSound?.sourceId === sourceId) return this.#lentSound.cuedSound;
    this.stop();
    const audioSourceSound = this.#options.createAudioSourceSound(recording);
    // Letting go of a file can be reported as an error too; only the sound in use has failed.
    audioSourceSound.addEventListener("error", () => {
      if (this.#lentSound?.cuedSound.mediaElement === audioSourceSound) this.#options.onFailed(sourceId);
    });
    const cuedSound = new CuedMedia(audioSourceSound, this.#startLatency);
    this.#lentSound = { sourceId, cuedSound };
    return cuedSound;
  }
}
