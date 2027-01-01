/**
 * Which recordings sound at a moment, where in their files, and how loud: the same answer for every room that plays.
 */
import { type AppliedVolume, getAppliedVolume } from "@feldspur/core/volume";
import { SECOND_DURATION_MS, toMilliseconds } from "@feldspur/core/time";
import type { SessionView, SourceView } from "../../../shared/api/index.ts";
import { isRecording } from "../fileTasks.ts";

/** Where a recording lies on the time axis: from its start up to, but not at, its end (`PlainDateTimeMs`). */
export interface RecordingRange {
  startPlainDateTimeMs: number;
  endPlainDateTimeMs: number;
}

/** A recording that can sound: an audio or video file with a position on the axis. */
export interface PlayableRecording extends RecordingRange {
  sourceId: string;
  /** What is done to its sound while it plays, as in the montage video; `null`: it sounds as in the file. */
  appliedVolume: AppliedVolume | null;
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

/**
 * Where a file lies on the time axis, as one value that is there or not.
 *
 * @returns `null` for a file without a place on the time axis: its start or its end is not known.
 */
export function findRecordingRange(
  source: Pick<SourceView, "startPlainDateTimeMs" | "endPlainDateTimeMs">,
): RecordingRange | null {
  const { startPlainDateTimeMs, endPlainDateTimeMs } = source;
  return startPlainDateTimeMs !== null && endPlainDateTimeMs !== null
    ? { startPlainDateTimeMs, endPlainDateTimeMs }
    : null;
}

/**
 * Whether a recording runs at a moment of the time axis: from its start up to, but not at, its end.
 *
 * @param plainDateTimeMs The moment; `null` for a point of a recording without a place on the time axis.
 */
export function isRecordingCovering(recording: RecordingRange, plainDateTimeMs: number | null): boolean {
  return (
    plainDateTimeMs !== null &&
    plainDateTimeMs >= recording.startPlainDateTimeMs &&
    plainDateTimeMs < recording.endPlainDateTimeMs
  );
}

/** The recordings under the playhead. */
export function findRecordingsAt(
  recordings: readonly PlayableRecording[],
  positionPlainDateTimeMs: number,
): PlayableRecording[] {
  return recordings.filter((recording) => isRecordingCovering(recording, positionPlainDateTimeMs));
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
 * What is done to the sound of a file when it is listened to: the same as in the montage video, from its volume
 * setting and its measured volume level.
 *
 * @returns `null` when the sound stays as it is in the file, and for a file without sound.
 */
export function getAppliedVolumeOfSource(source: Pick<SourceView, "volume">): AppliedVolume | null {
  return source.volume && getAppliedVolume(source.volume.volumeSetting, source.volume.volumeLevelDb);
}
