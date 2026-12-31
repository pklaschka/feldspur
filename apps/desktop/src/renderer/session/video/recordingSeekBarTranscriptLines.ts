/**
 * The transcript lines of a recording as its seek bar in the lightbox of a video marks and names them
 * (`RecordingSeekBar`). Pure calculation, tested in `apps/desktop/test/renderer/session/recording-seek-bar.test.ts`.
 */
import type { TranscriptLineView } from "../../../shared/api/index.ts";

/** A transcript line as the seek bar knows it: where its stroke stands, and what the mark at the pointer says of it. */
export type SeekBarTranscriptLine = Pick<TranscriptLineView, "atMediaMs" | "speaker" | "text">;

/** The mark at the pointer names at most this many characters of a line's text; the rest is cut (“…”). */
const TRANSCRIPT_LINE_BEGINNING_MAX_CHARACTER_COUNT = 60;

/** The transcript lines of one recording, in the order of their points. */
export function getTranscriptLinesOfRecording(
  transcriptLines: readonly TranscriptLineView[],
  sourceId: string,
): SeekBarTranscriptLine[] {
  return transcriptLines
    .filter((transcriptLine) => transcriptLine.sourceId === sourceId)
    .toSorted((a, b) => a.atMediaMs - b.atMediaMs);
}

/**
 * The transcript line whose stroke a point of the seek bar lies on: the nearest one within reach.
 *
 * @param pointedMediaMs The point, in ms from the start of the file.
 * @param reachDurationMs How far from the point a line's stroke may stand, in ms.
 * @returns `null` where no stroke is within reach.
 */
export function findTranscriptLineNear(
  transcriptLines: readonly SeekBarTranscriptLine[],
  pointedMediaMs: number,
  reachDurationMs: number,
): SeekBarTranscriptLine | null {
  let nearestTranscriptLine: SeekBarTranscriptLine | null = null;
  let nearestDistanceMs = reachDurationMs;
  for (const transcriptLine of transcriptLines) {
    const distanceMs = Math.abs(transcriptLine.atMediaMs - pointedMediaMs);
    if (distanceMs > nearestDistanceMs) continue;
    nearestTranscriptLine = transcriptLine;
    nearestDistanceMs = distanceMs;
  }
  return nearestTranscriptLine;
}

/**
 * How a transcript line begins, for the mark at the pointer: who speaks, where that is written down, and the first
 * words (“IV: Und wie lange stehen Sie schon hier …”).
 */
export function formatTranscriptLineBeginning(transcriptLine: Pick<SeekBarTranscriptLine, "speaker" | "text">): string {
  const text = transcriptLine.text.trim().replaceAll(/\s+/g, " ");
  const textStart =
    text.length > TRANSCRIPT_LINE_BEGINNING_MAX_CHARACTER_COUNT
      ? `${text.slice(0, TRANSCRIPT_LINE_BEGINNING_MAX_CHARACTER_COUNT).trimEnd()}…`
      : text;
  return transcriptLine.speaker ? `${transcriptLine.speaker}: ${textStart}` : textStart;
}
