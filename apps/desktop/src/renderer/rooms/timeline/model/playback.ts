/** What the playback of the time axis makes of the playhead: the frame of a video, the recordings heard. */
import { clampToRange, getMediaSecondsAt, type RecordingRange } from "../../../model/index.ts";

/**
 * The point of the video to show for a playhead, in seconds from the start of the file: the point under the playhead
 * while that is inside the recording, 0 (the first frame) while it is before it or has no position, and past the end
 * the recording's length (the last frame) or 0.
 *
 * @param recordingRange `null` for a video without a place on the axis: always 0.
 */
export function getShownMediaSeconds(
  recordingRange: RecordingRange | null,
  positionPlainDateTimeMs: number | null,
  showsLastFramePastEnd: boolean,
): number {
  if (recordingRange === null || positionPlainDateTimeMs === null) return 0;
  const isPastEnd = positionPlainDateTimeMs >= recordingRange.endPlainDateTimeMs;
  if (isPastEnd && !showsLastFramePastEnd) return 0;
  const shownPlainDateTimeMs = clampToRange(recordingRange, positionPlainDateTimeMs);
  return getMediaSecondsAt(recordingRange, shownPlainDateTimeMs);
}

/**
 * The recordings the axis lets sound: all that can, or the one chosen under “Ton hören von” below a video in the lightbox.
 * Each keeps the volume that applies to it.
 *
 * @param onlyAudibleSourceId The chosen recording (`TimelineState.onlyAudibleSourceId`); `null` for all. One that cannot
 *   sound (it has no place on the axis any more) leaves the axis silent.
 */
export function getAudibleRecordings<Recording extends { sourceId: string }>(
  playableRecordings: readonly Recording[],
  onlyAudibleSourceId: string | null,
): readonly Recording[] {
  return onlyAudibleSourceId === null
    ? playableRecordings
    : playableRecordings.filter((recording) => recording.sourceId === onlyAudibleSourceId);
}
