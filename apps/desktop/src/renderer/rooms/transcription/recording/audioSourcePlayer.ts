/**
 * The second player beside the open recording's own (`recordingMediaPlayer.ts`): it lends another recording's sound
 * (“Ton hören von”), kept in step as the time axis keeps its sounds (`syncSounds`). No React in here. Tested with the
 * player it belongs to, in `apps/desktop/test/room-transcription-recording-player.test.ts`.
 */
import type { AppliedVolume } from "@feldspur/core/volume";
import { stopSounds, syncSounds, type PlayableRecording } from "../../../session/index.ts";

/** What is needed of the media element that plays another recording's sound. */
export type AudioSourceSound = Pick<
  HTMLMediaElement,
  "currentTime" | "paused" | "play" | "pause" | "removeAttribute" | "load" | "playbackRate" | "addEventListener"
>;

/** What an `AudioSourcePlayer` is made from. */
export interface AudioSourcePlayerOptions {
  /** Makes the media element for another recording's sound, loaded and with its volume applied. */
  createAudioSourceSound: (recording: PlayableRecording) => AudioSourceSound;
  /** Lets a sound be heard with the volume that applies to it (`applyVolume` of `platform`). */
  applyVolume: (audioSourceSound: AudioSourceSound, appliedVolume: AppliedVolume | null) => void;
  /** Takes a sound out of the audio graph as it goes (`releaseVolume` of `platform`). */
  releaseVolume: (audioSourceSound: AudioSourceSound) => void;
  /** Told the recording whose sound cannot be played. */
  onFailed: (sourceId: string) => void;
}

/** Plays the sound of one other recording along with the open one. It leads nothing: `follow` says where it stands. */
export class AudioSourcePlayer {
  readonly #options: AudioSourcePlayerOptions;
  readonly #audioSourceSounds = new Map<string, AudioSourceSound>();

  constructor(options: AudioSourcePlayerOptions) {
    this.#options = options;
  }

  /** Brings the sound of a recording in step with a moment of the time axis, or stops it where it does not reach. */
  follow(recording: PlayableRecording, positionPlainDateTimeMs: number, playbackRate: number): void {
    syncSounds(
      this.#audioSourceSounds,
      [recording],
      positionPlainDateTimeMs,
      () => this.#startSound(recording, playbackRate),
      this.#options.releaseVolume,
    );
  }

  setPlaybackRate(playbackRate: number): void {
    for (const audioSourceSound of this.#audioSourceSounds.values()) audioSourceSound.playbackRate = playbackRate;
  }

  /** Takes over the volumes a new view of the session holds. */
  applyVolumes(recordings: readonly PlayableRecording[]): void {
    for (const { sourceId, appliedVolume } of recordings) {
      const audioSourceSound = this.#audioSourceSounds.get(sourceId);
      if (audioSourceSound) this.#options.applyVolume(audioSourceSound, appliedVolume);
    }
  }

  stop(): void {
    stopSounds(this.#audioSourceSounds, this.#options.releaseVolume);
  }

  #startSound(recording: PlayableRecording, playbackRate: number): AudioSourceSound {
    const audioSourceSound = this.#options.createAudioSourceSound(recording);
    audioSourceSound.playbackRate = playbackRate;
    audioSourceSound.addEventListener("error", () => this.#options.onFailed(recording.sourceId));
    return audioSourceSound;
  }
}
