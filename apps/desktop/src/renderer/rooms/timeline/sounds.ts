/**
 * Which recordings sound at a moment of the time axis, and keeping their players in step with the playhead. The
 * playhead leads: it moves with the clock, and every recording under it is put at the matching point of its file.
 * So several devices play together as the axis lays them, which is how one hears whether the clocks fit.
 */
import type { SessionView } from "../../../shared/api.ts";

/** A recording that can sound: an audio or video file with a position on the axis. */
export interface PlayableRecording {
  sourceId: string;
  startPlainDateTimeMs: number;
  endPlainDateTimeMs: number;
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

/** A sound further than this from where the playhead puts it is set anew; below it, the ear does not notice. */
const MAX_DRIFT_SECONDS = 0.25;

/** The session's recordings that can sound: audio and video with a start and an end on the axis. */
export function getPlayableRecordings(sessionView: Pick<SessionView, "sources">): PlayableRecording[] {
  return sessionView.sources.flatMap((source) => {
    const isRecording = source.kind === "audio" || source.kind === "video";
    if (!isRecording || source.startPlainDateTimeMs === null || source.endPlainDateTimeMs === null) return [];
    const { startPlainDateTimeMs, endPlainDateTimeMs } = source;
    return endPlainDateTimeMs > startPlainDateTimeMs
      ? [{ sourceId: source.id, startPlainDateTimeMs, endPlainDateTimeMs }]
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
 * Brings the sounds in step with the playhead: starts one for every recording under it at the matching point of the
 * file, sets a sound anew that has drifted, and stops those the playhead has left. `sounds` is changed in place.
 * A sound is started once: one that cannot play (missing original, unknown format) or has reached the end of its
 * file stays silent until the playhead leaves the recording, instead of being started anew at every frame.
 *
 * @param sounds The sounds playing so far, by the id of their source.
 * @param createSound Makes the player for a source; called once per recording that comes under the playhead.
 */
export function syncSounds(
  sounds: Map<string, Sound>,
  recordings: readonly PlayableRecording[],
  positionPlainDateTimeMs: number,
  createSound: (sourceId: string) => Sound,
): void {
  const recordingsAtPosition = findRecordingsAt(recordings, positionPlainDateTimeMs);
  const sourceIdsAtPosition = new Set(recordingsAtPosition.map((recording) => recording.sourceId));
  for (const [sourceId, sound] of sounds) {
    if (sourceIdsAtPosition.has(sourceId)) continue;
    releaseSound(sound);
    sounds.delete(sourceId);
  }
  for (const recording of recordingsAtPosition) {
    const mediaSeconds = (positionPlainDateTimeMs - recording.startPlainDateTimeMs) / 1000;
    const sound = sounds.get(recording.sourceId);
    if (!sound) {
      const newSound = createSound(recording.sourceId);
      sounds.set(recording.sourceId, newSound);
      newSound.currentTime = mediaSeconds;
      // A file that cannot play stays silent; the others go on.
      void newSound.play().catch(() => {});
    } else if (!sound.paused && Math.abs(sound.currentTime - mediaSeconds) > MAX_DRIFT_SECONDS) {
      sound.currentTime = mediaSeconds;
    }
  }
}

/** Stops all sounds and forgets them. */
export function stopSounds(sounds: Map<string, Sound>): void {
  for (const sound of sounds.values()) releaseSound(sound);
  sounds.clear();
}

/**
 * Stops a sound and lets go of its file. `pause()` alone keeps the media player in Chromium until the element is
 * collected, and a page may only hold a limited number of them: every start of playing makes new sounds.
 */
function releaseSound(sound: Sound): void {
  sound.pause();
  sound.removeAttribute("src");
  sound.load();
}
