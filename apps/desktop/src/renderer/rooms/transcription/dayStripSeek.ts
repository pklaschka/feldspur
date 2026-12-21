/**
 * Where a time asked for on the day strip leads in the room “Transkription”: to a point of the open recording, into
 * another recording that runs at that time, or nowhere. Pure, tested in
 * `apps/desktop/test/room-transcription-day-strip.test.ts`.
 */
import type { SessionView, SourceView } from "../../../shared/api.ts";
import { findMediaMsAtPlayhead } from "../../session/index.ts";
import { getRecordings } from "./subject.ts";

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
 *   no recording runs at that time.
 */
export function findRecordingPointAtPlainDateTimeMs(
  sessionView: Pick<SessionView, "sources" | "transcript">,
  plainDateTimeMs: number,
  openRecording: SourceView | null,
): RecordingPoint | null {
  const recordingPoints = getRecordings(sessionView).flatMap((source): RecordingPoint[] => {
    const atMediaMs = source.startPlainDateTimeMs === null ? null : findMediaMsAtPlayhead(source, plainDateTimeMs);
    return atMediaMs === null ? [] : [{ source, atMediaMs }];
  });
  const openRecordingPoint = recordingPoints.find((recordingPoint) => recordingPoint.source.id === openRecording?.id);
  if (openRecordingPoint) return openRecordingPoint;
  const sameDeviceRecordingPoint =
    openRecording?.deviceId != null
      ? recordingPoints.find((recordingPoint) => recordingPoint.source.deviceId === openRecording.deviceId)
      : undefined;
  if (sameDeviceRecordingPoint) return sameDeviceRecordingPoint;
  const countLines = (sourceId: string) => sessionView.transcript.filter((line) => line.sourceId === sourceId).length;
  let bestRecordingPoint: RecordingPoint | null = null;
  let bestLineCount = -1;
  for (const recordingPoint of recordingPoints) {
    const lineCount = countLines(recordingPoint.source.id);
    if (lineCount > bestLineCount) {
      bestRecordingPoint = recordingPoint;
      bestLineCount = lineCount;
    }
  }
  return bestRecordingPoint;
}
