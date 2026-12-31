/**
 * Which recordings sound at a moment of the time axis or soon after, and where in their files. Keeping them in step is
 * up to `mediaSync`: `AxisSounds` (`rooms/timeline`) and `AudioSourcePlayer` (`rooms/transcription`) build on both.
 */
import type { AppliedVolume } from "@feldspur/core/volume";
import { SECOND_DURATION_MS, toMilliseconds } from "@feldspur/core/time";
import type { SessionView } from "../../shared/api/index.ts";
import { isRecording } from "../files/index.ts";
import { getAppliedVolumeOfSource } from "../platform/index.ts";

/** A recording that can sound: an audio or video file with a position on the axis. */
export interface PlayableRecording {
  sourceId: string;
  startPlainDateTimeMs: number;
  endPlainDateTimeMs: number;
  /** What is done to its sound while it plays, as in the montage video; `null`: it sounds as in the file. */
  appliedVolume: AppliedVolume | null;
}

/**
 * What the player needs of a media element. `HTMLAudioElement` fits; a test hands in its own.
 */
export interface Sound {
  /** Point in the file, in seconds. */
  currentTime: number;
  readonly paused: boolean;
  play: () => Promise<void>;
  pause: () => void;
  /** With `load()`, lets go of the file: `removeAttribute("src")`. */
  removeAttribute: (name: "src") => void;
  load: () => void;
}

/** A recording is loaded this long before the playhead reaches it. */
const PREPARATION_DURATION_MS = toMilliseconds({ seconds: 5 });

/** The session's recordings that can sound: audio and video with a start and an end on the axis. */
export function getPlayableRecordings(sessionView: Pick<SessionView, "sources">): PlayableRecording[] {
  return sessionView.sources.flatMap((source) => {
    if (!isRecording(source) || source.startPlainDateTimeMs === null || source.endPlainDateTimeMs === null) return [];
    const { startPlainDateTimeMs, endPlainDateTimeMs } = source;
    return endPlainDateTimeMs > startPlainDateTimeMs
      ? [
          {
            sourceId: source.id,
            startPlainDateTimeMs,
            endPlainDateTimeMs,
            appliedVolume: getAppliedVolumeOfSource(source),
          },
        ]
      : [];
  });
}

/** The recordings under the playhead. */
export function findRecordingsAt(
  recordings: readonly PlayableRecording[],
  positionPlainDateTimeMs: number,
): PlayableRecording[] {
  return recordings.filter(
    (recording) =>
      positionPlainDateTimeMs >= recording.startPlainDateTimeMs &&
      positionPlainDateTimeMs < recording.endPlainDateTimeMs,
  );
}

/** The recordings under the playhead and those it reaches soon, which are to be loaded by then. */
export function findRecordingsNear(
  recordings: readonly PlayableRecording[],
  positionPlainDateTimeMs: number,
): PlayableRecording[] {
  return recordings.filter(
    (recording) =>
      positionPlainDateTimeMs >= recording.startPlainDateTimeMs - PREPARATION_DURATION_MS &&
      positionPlainDateTimeMs < recording.endPlainDateTimeMs,
  );
}

/** Where in the file of a recording a moment of the time axis lies, in seconds; negative before the recording begins. */
export function getMediaSecondsAt(
  recording: Pick<PlayableRecording, "startPlainDateTimeMs">,
  plainDateTimeMs: number,
): number {
  return (plainDateTimeMs - recording.startPlainDateTimeMs) / SECOND_DURATION_MS;
}

/**
 * Stops a sound and lets go of its file. `pause()` alone keeps the media player in Chromium until the element is
 * collected, and a page may only hold a limited number of them: every start of playing makes new sounds.
 */
export function releaseSound(sound: Sound): void {
  sound.pause();
  sound.removeAttribute("src");
  sound.load();
}
