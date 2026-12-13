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
}

/** A sound further than this from where the playhead puts it is set anew; below it, the ear does not notice. */
const MAX_DRIFT_SECONDS = 0.25;

/** The session's recordings that can sound: audio and video with a start and an end on the axis. */
export function getPlayableRecordings(view: Pick<SessionView, "rows">): PlayableRecording[] {
  return view.rows.flatMap((row) => {
    const isRecording = row.kind === "audio" || row.kind === "video";
    if (!isRecording || row.startPlainDateTimeMs === null || row.endPlainDateTimeMs === null) return [];
    const { startPlainDateTimeMs, endPlainDateTimeMs } = row;
    return endPlainDateTimeMs > startPlainDateTimeMs
      ? [{ sourceId: row.id, startPlainDateTimeMs, endPlainDateTimeMs }]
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
    sound.pause();
    sounds.delete(sourceId);
  }
  for (const recording of recordingsAtPosition) {
    const mediaSeconds = (positionPlainDateTimeMs - recording.startPlainDateTimeMs) / 1000;
    let sound = sounds.get(recording.sourceId);
    if (!sound) {
      sound = createSound(recording.sourceId);
      sounds.set(recording.sourceId, sound);
    }
    const hasDrifted = Math.abs(sound.currentTime - mediaSeconds) > MAX_DRIFT_SECONDS;
    if (sound.paused || hasDrifted) sound.currentTime = mediaSeconds;
    // A file that cannot play (missing original, unknown format) stays silent; the others go on.
    if (sound.paused) void sound.play().catch(() => {});
  }
}

/** Stops all sounds and forgets them. */
export function stopSounds(sounds: Map<string, Sound>): void {
  for (const sound of sounds.values()) sound.pause();
  sounds.clear();
}
