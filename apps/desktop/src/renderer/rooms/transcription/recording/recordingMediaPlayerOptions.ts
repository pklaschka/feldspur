import type { AppliedVolume } from "@feldspur/core/volume";
import type { PlayableRecording } from "../../../session/index.ts";
import type { AudioSourcePlayerOptions, AudioSourceSound } from "./audioSourcePlayer.ts";

/** What the player needs to know of the session; handed anew whenever the session's view changes. */
export interface RecordingPlayerSession {
  /** Length of the open recording in ms; `null` while only the file itself can tell. */
  recordingDurationMs: number | null;
  /** Where the open recording starts on the time axis; `null` without a place there. */
  startPlainDateTimeMs: number | null;
  /** The original file is not at its place: nothing can play. */
  isOriginalMissing: boolean;
  /** What is done to the open recording's own sound; `null`: it sounds as in the file. */
  appliedVolume: AppliedVolume | null;
  /** The other recordings whose sound can be chosen (`getAudioSourceCandidates`). */
  audioSourceCandidates: readonly PlayableRecording[];
}

/** What a `RecordingMediaPlayer` is made from. */
export interface RecordingMediaPlayerOptions extends Pick<AudioSourcePlayerOptions, "createAudioSourceSound"> {
  sourceId: string;
  session: RecordingPlayerSession;
  /** Where the playback starts, in ms from the start of the file. */
  positionMediaMs: number;
  /** The tempo it starts with. */
  playbackRate: number;
  /** Whose sound is heard at the start; the recording's own id for its own. */
  audioSourceId: string;
  /** Lets a player sound with the volume that applies to it (`applyVolume` of `platform`). */
  applyVolume: (player: HTMLMediaElement | AudioSourceSound, appliedVolume: AppliedVolume | null) => void;
  /** Takes a player out of the audio graph as it goes (`releaseVolume` of `platform`). */
  releaseVolume: (player: HTMLMediaElement | AudioSourceSound) => void;
  /**
   * Told the moment on the time axis the playback stands at, at every change, for the shared playhead; not called
   * for a recording without a place there.
   */
  reportPlainDateTimeMs: (positionPlainDateTimeMs: number) => void;
}
