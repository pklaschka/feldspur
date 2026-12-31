/**
 * “Ton hören von”: which other recordings can lend their sound to the picture of the open one, and whether the chosen
 * one runs at a point. Pure, tested in `apps/desktop/test/renderer/session/session-audio-sources.test.ts`.
 */
import type { SessionView, SourceView } from "../../shared/api/index.ts";
import { getPlayableRecordings, type PlayableRecording } from "./sounds.ts";

/** Where a recording lies on the time axis: from its start up to, but not at, its end (`PlainDateTimeMs`). */
export interface RecordingRange {
  startPlainDateTimeMs: number;
  endPlainDateTimeMs: number;
}

/**
 * The recordings whose sound can be heard with the open one: every other recording with a place on the time axis
 * that runs at some moment the open one runs too, in the order of the session.
 *
 * @param source The open recording; without a place on the time axis nothing runs “at the same time”.
 * @param playableRecordings The session's recordings that can sound (`getPlayableRecordings`).
 */
export function getAudioSourceCandidates(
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
 * The recordings of a session whose sound can be heard with the open one: those that run at the same time
 * (`getAudioSourceCandidates`) and whose original can be read, since one that is missing or unreadable cannot sound.
 */
export function getAudioSourceCandidatesOfSession(
  sessionView: Pick<SessionView, "sources">,
  source: Pick<SourceView, "id" | "startPlainDateTimeMs" | "endPlainDateTimeMs">,
): PlayableRecording[] {
  return getAudioSourceCandidates(source, getReadableRecordings(sessionView));
}

/**
 * Whether a recording can (still) be heard with the picture of the open one: the open one itself while it has a place
 * on the time axis and its original can be read, or another one the choice offers
 * (`getAudioSourceCandidatesOfSession`).
 */
export function isAudioSourceAvailable(
  sessionView: Pick<SessionView, "sources">,
  source: Pick<SourceView, "id" | "startPlainDateTimeMs" | "endPlainDateTimeMs">,
  audioSourceId: string,
): boolean {
  const recordings =
    audioSourceId === source.id
      ? getReadableRecordings(sessionView)
      : getAudioSourceCandidatesOfSession(sessionView, source);
  return recordings.some((recording) => recording.sourceId === audioSourceId);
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

/** The session's recordings that can sound and whose original is neither missing nor unreadable. */
function getReadableRecordings(sessionView: Pick<SessionView, "sources">): PlayableRecording[] {
  return getPlayableRecordings({
    sources: sessionView.sources.filter(({ file }) => file !== "missing" && file !== "unreadable"),
  });
}
