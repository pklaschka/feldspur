/** Which lines of a session's transcription belong to a recording. */
import type { TranscriptLineView } from "../../shared/api/index.ts";

/** The lines of one recording out of all lines of the session, sorted by their time mark. */
export function getTranscriptLinesOfRecording(
  transcriptLines: readonly TranscriptLineView[],
  sourceId: string,
): TranscriptLineView[] {
  return transcriptLines
    .filter((transcriptLine) => transcriptLine.sourceId === sourceId)
    .toSorted((a, b) => a.atMediaMs - b.atMediaMs);
}
