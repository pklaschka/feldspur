/**
 * Which recordings sound at a moment of the time axis, and letting one of them sound along with another player
 * (`syncSounds`). Several recordings that sound together are kept in step more closely: the time axis does so with
 * `AxisSounds` (`rooms/timeline`), on top of `mediaSync`.
 */
import type { AppliedVolume } from "@feldspur/core/volume";
import { SECOND_DURATION_MS } from "@feldspur/core/time";
import type { SessionView } from "../../shared/api.ts";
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

/**
 * A borrowed sound (“Ton hören von” in the room “Transkription”) further than this from its point is set anew. Below
 * that it stays off, which can be noticed: at a quarter of a second, lips and sound are visibly apart. No second sound
 * is heard beside it; recordings that sound together have the much closer `MAX_SOUND_DRIFT_SECONDS`.
 */
const MAX_BORROWED_SOUND_DRIFT_SECONDS = 0.25;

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

/**
 * Brings the sounds roughly in step with the playhead: starts one for every recording under it at the matching point
 * of the file, sets a sound anew that has drifted, and stops those the playhead has left. `sounds` is changed in place.
 * A sound is started once: one that cannot play (missing original, unknown format) or has reached the end of its
 * file stays silent until the playhead leaves the recording, instead of being started anew at every frame.
 *
 * @param sounds The sounds playing so far, by the id of their source.
 * @param createSound Makes the player for a recording; called once per recording that comes under the playhead.
 * @param onRelease Told every sound that was stopped and forgotten, for whoever holds more of it than its file.
 */
export function syncSounds<PlayerSound extends Sound>(
  sounds: Map<string, PlayerSound>,
  recordings: readonly PlayableRecording[],
  positionPlainDateTimeMs: number,
  createSound: (recording: PlayableRecording) => PlayerSound,
  onRelease?: (sound: PlayerSound) => void,
): void {
  const recordingsAtPosition = findRecordingsAt(recordings, positionPlainDateTimeMs);
  const sourceIdsAtPosition = new Set(recordingsAtPosition.map((recording) => recording.sourceId));
  for (const [sourceId, sound] of sounds) {
    if (sourceIdsAtPosition.has(sourceId)) continue;
    releaseSound(sound);
    onRelease?.(sound);
    sounds.delete(sourceId);
  }
  for (const recording of recordingsAtPosition) {
    const mediaSeconds = (positionPlainDateTimeMs - recording.startPlainDateTimeMs) / SECOND_DURATION_MS;
    const sound = sounds.get(recording.sourceId);
    if (!sound) {
      const newSound = createSound(recording);
      sounds.set(recording.sourceId, newSound);
      newSound.currentTime = mediaSeconds;
      // A file that cannot play stays silent; the others go on.
      void newSound.play().catch(() => {});
    } else if (!sound.paused && Math.abs(sound.currentTime - mediaSeconds) > MAX_BORROWED_SOUND_DRIFT_SECONDS) {
      sound.currentTime = mediaSeconds;
    }
  }
}

/**
 * Stops all sounds and forgets them.
 *
 * @param onRelease Told every sound that was stopped, as in `syncSounds`.
 */
export function stopSounds<PlayerSound extends Sound>(
  sounds: Map<string, PlayerSound>,
  onRelease?: (sound: PlayerSound) => void,
): void {
  for (const sound of sounds.values()) {
    releaseSound(sound);
    onRelease?.(sound);
  }
  sounds.clear();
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
