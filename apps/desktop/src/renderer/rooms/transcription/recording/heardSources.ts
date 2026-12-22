/**
 * “Ton hören von”: which other recordings can lend their sound to the picture of the open one, and whether the chosen
 * one runs at a point. Pure, tested in `apps/desktop/test/room-transcription-heard-sources.test.ts`.
 */
import type { SourceView } from "../../../../shared/api.ts";
import type { PlayableRecording } from "../../../session/index.ts";

/** Where a recording lies on the time axis, as far as the choice needs it. */
type RecordingRange = Pick<PlayableRecording, "startPlainDateTimeMs" | "endPlainDateTimeMs">;

/**
 * The recordings whose sound can be heard with the open one: every other recording with a place on the time axis
 * that runs at some moment the open one runs too, in the order of the session.
 *
 * @param source The open recording; without a place on the time axis nothing runs “at the same time”.
 * @param playableRecordings The session's recordings that can sound (`getPlayableRecordings`).
 */
export function getHeardSourceCandidates(
  source: Pick<SourceView, "id" | "startPlainDateTimeMs" | "endPlainDateTimeMs">,
  playableRecordings: readonly PlayableRecording[],
): PlayableRecording[] {
  const { startPlainDateTimeMs, endPlainDateTimeMs } = source;
  if (startPlainDateTimeMs === null || endPlainDateTimeMs === null) return [];
  return playableRecordings.filter(
    (recording) =>
      recording.sourceId !== source.id &&
      recording.startPlainDateTimeMs < endPlainDateTimeMs &&
      recording.endPlainDateTimeMs > startPlainDateTimeMs,
  );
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
