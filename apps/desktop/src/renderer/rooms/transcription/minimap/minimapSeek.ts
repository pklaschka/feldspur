/**
 * Where a time asked for on the minimap leads in the room “Transkription”: to a point of the open recording, into
 * another recording that runs at that time, or nowhere; and, for a key that stepped into a stretch without a recording,
 * on to the next recording that way. Pure, tested in `apps/desktop/test/renderer/rooms/transcription/room-transcription-minimap-seek.test.ts`.
 */
import { MINUTE_DURATION_MS } from "@feldspur/core/time";
import type { SessionView, SourceView } from "../../../../shared/api/index.ts";
import { findMediaMsAtPlayhead, type MinimapSeekDirection } from "../../../session/index.ts";
import { getRecordings } from "../subject/index.ts";
import { getTranscriptLinesOfRecording } from "../recordingTranscript/index.ts";

/** A recording and the point in it, in ms from the start of the file, at which it stands at a time. */
export interface RecordingPoint {
  source: SourceView;
  atMediaMs: number;
}

/**
 * The recording that runs at a time, and the point in it.
 *
 * @param plainDateTimeMs The time asked for, as the time axis counts it.
 * @param openRecording The recording open in the room; `null` while something else is shown.
 * @returns The open recording if it covers the time. Otherwise, of the recordings that cover it, the first of the same
 *   device as the open one, otherwise the one with the most lines (the earlier one if two have as many). `null` when
 *   no recording runs or ends at that time.
 */
export function findRecordingPointAtPlainDateTimeMs(
  sessionView: Pick<SessionView, "sources" | "transcriptLines">,
  plainDateTimeMs: number,
  openRecording: SourceView | null,
): RecordingPoint | null {
  const recordingPoints = getRecordingPoints(getRecordings(sessionView), plainDateTimeMs);
  const openRecordingPoint = recordingPoints.find((recordingPoint) => recordingPoint.source.id === openRecording?.id);
  if (openRecordingPoint) return openRecordingPoint;
  const sameDeviceRecordingPoint =
    openRecording?.deviceId != null
      ? recordingPoints.find((recordingPoint) => recordingPoint.source.deviceId === openRecording.deviceId)
      : undefined;
  if (sameDeviceRecordingPoint) return sameDeviceRecordingPoint;
  const countTranscriptLines = (sourceId: string) =>
    getTranscriptLinesOfRecording(sessionView.transcriptLines, sourceId).length;
  let bestRecordingPoint: RecordingPoint | null = null;
  let bestTranscriptLineCount = -1;
  for (const recordingPoint of recordingPoints) {
    const transcriptLineCount = countTranscriptLines(recordingPoint.source.id);
    if (transcriptLineCount > bestTranscriptLineCount) {
      bestRecordingPoint = recordingPoint;
      bestTranscriptLineCount = transcriptLineCount;
    }
  }
  return bestRecordingPoint;
}

/**
 * Where a key on the minimap leads that stepped to a time at which no recording runs: on to the nearest recording in
 * the direction of the step, so the arrow keys get across a stretch without recordings. Stepping later lands at the
 * start of the next recording, stepping earlier a minute (one step of the arrow keys) before the end of the one
 * before, or at its start if it is shorter.
 *
 * @param plainDateTimeMs The time the key asked for, at which nothing runs.
 * @returns `null` when no recording lies in that direction.
 */
export function findNextRecordingPoint(
  sessionView: Pick<SessionView, "sources">,
  plainDateTimeMs: number,
  direction: MinimapSeekDirection,
): RecordingPoint | null {
  const placedRecordings = getRecordings(sessionView).flatMap((source) =>
    source.startPlainDateTimeMs === null || source.endPlainDateTimeMs === null
      ? []
      : [{ source, startPlainDateTimeMs: source.startPlainDateTimeMs, endPlainDateTimeMs: source.endPlainDateTimeMs }],
  );
  if (direction === "later") {
    const nextRecording = placedRecordings
      .filter((recording) => recording.startPlainDateTimeMs > plainDateTimeMs)
      .toSorted((a, b) => a.startPlainDateTimeMs - b.startPlainDateTimeMs)[0];
    return nextRecording ? { source: nextRecording.source, atMediaMs: 0 } : null;
  }
  const previousRecording = placedRecordings
    .filter((recording) => recording.endPlainDateTimeMs <= plainDateTimeMs)
    .toSorted((a, b) => b.endPlainDateTimeMs - a.endPlainDateTimeMs)[0];
  if (!previousRecording) return null;
  const durationMs = previousRecording.endPlainDateTimeMs - previousRecording.startPlainDateTimeMs;
  return { source: previousRecording.source, atMediaMs: Math.max(0, durationMs - MINUTE_DURATION_MS) };
}

/**
 * The recordings that run at a time, each with the point in it. Where none does, those that end at that very moment, at
 * their end: the end of the session (key End) is the end of its last recording.
 */
function getRecordingPoints(recordings: readonly SourceView[], plainDateTimeMs: number): RecordingPoint[] {
  const runningRecordingPoints = recordings.flatMap((source): RecordingPoint[] => {
    const atMediaMs = source.startPlainDateTimeMs === null ? null : findMediaMsAtPlayhead(source, plainDateTimeMs);
    return atMediaMs === null ? [] : [{ source, atMediaMs }];
  });
  if (runningRecordingPoints.length > 0) return runningRecordingPoints;
  return recordings.flatMap((source) =>
    source.startPlainDateTimeMs !== null && source.endPlainDateTimeMs === plainDateTimeMs
      ? [{ source, atMediaMs: plainDateTimeMs - source.startPlainDateTimeMs }]
      : [],
  );
}
