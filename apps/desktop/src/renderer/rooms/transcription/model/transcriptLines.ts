/**
 * Pure rules for the lines of a recording in the room “Transkription”: the speaker label typed in front of a sentence,
 * one paragraph per line, where a line is split and which time mark the second half gets, which line is heard at a
 * point, and how a line's time reads. Tested in `apps/desktop/test/renderer/rooms/transcription/recording/room-transcription-transcript-lines.test.ts`.
 */
import { toPlainTimeString, toMilliseconds } from "@feldspur/core/time";
import type { SourceView, TranscriptLineSplit, TranscriptLineView } from "../../../../shared/api/index.ts";
import { formatDurationDigits } from "../../../i18n/index.ts";

/** What `splitTranscriptLineText` needs to know besides the line. */
export interface TranscriptLineSplitSurroundings {
  /**
   * The point heard right now, in ms from the start of the file; `null` when there is none to go by (the original is
   * missing), so the time mark is always guessed.
   */
  positionMediaMs: number | null;
  /** The time mark of the next line of the recording, in ms from the start of the file; `null` after the last line. */
  nextAtMediaMs: number | null;
}

/**
 * A speaker label in front of a sentence (“B1: Und dann …”): a letter, then up to five letters or digits, a colon and
 * white space. It starts with a letter so a time such as “10: ” stays text. The colon alone (“: Türknallen”) is the
 * empty label: nobody speaks.
 */
const LEADING_SPEAKER_PATTERN = /^\s*((?:\p{L}[\p{L}\d]{0,5})?):\s+(.*)$/su;

/** How many characters of a text are spoken in a second, roughly; for guessing a time mark. */
const SPOKEN_CHARACTERS_PER_SECOND = 15;
/** How long a character takes to say, not rounded: a time mark is rounded once it is reckoned. */
const SPOKEN_CHARACTER_DURATION_MS = toMilliseconds({ seconds: 1 }) / SPOKEN_CHARACTERS_PER_SECOND;

/**
 * Reads a speaker label typed in front of a text and parts it from the text (“B1: Kommen Sie …” → “B1” and “Kommen Sie …”), as soon as white
 * space follows the colon. A colon without a label means nobody speaks (`speaker` is then empty).
 *
 * @returns The label and the text without it; `null` when the text does not begin with a label.
 */
export function parseLeadingSpeaker(text: string): { speaker: string; text: string } | null {
  const match = LEADING_SPEAKER_PATTERN.exec(text);
  return match ? { speaker: match[1]!, text: match[2]! } : null;
}

/** Turns line breaks (from pasting, say) into single spaces: a transcript line is one paragraph. */
export function toOneParagraph(text: string): string {
  return text.replace(/\s*[\r\n]+\s*/g, " ");
}

/**
 * Splits a line at the text cursor (“Hier teilen”); white space at the seam goes. The second half gets the point heard
 * right now if that lies between this line and the next (one has just listened there); otherwise its time mark is
 * guessed from the length of the first half, `SPOKEN_CHARACTER_DURATION_MS` per character, and stays at least 1 ms
 * after this line and 1 ms before the next.
 *
 * @param caretIndex Where the text cursor stands, as an index into the line's text.
 * @returns What `splitTranscriptLine` takes; `null` when one half would be empty (cursor at the start or the end).
 */
export function splitTranscriptLineText(
  transcriptLine: Pick<TranscriptLineView, "atMediaMs" | "text">,
  caretIndex: number,
  { positionMediaMs, nextAtMediaMs }: TranscriptLineSplitSurroundings,
): TranscriptLineSplit | null {
  const firstText = transcriptLine.text.slice(0, caretIndex).trim();
  const secondText = transcriptLine.text.slice(caretIndex).trim();
  if (!firstText || !secondText) return null;
  const isPositionInsideTranscriptLine =
    positionMediaMs !== null &&
    positionMediaMs > transcriptLine.atMediaMs &&
    (nextAtMediaMs === null || positionMediaMs < nextAtMediaMs);
  if (isPositionInsideTranscriptLine) return { firstText, secondText, secondAtMediaMs: Math.round(positionMediaMs) };
  const guessedAtMediaMs = transcriptLine.atMediaMs + Math.round(firstText.length * SPOKEN_CHARACTER_DURATION_MS);
  const latestAtMediaMs = nextAtMediaMs === null ? guessedAtMediaMs : nextAtMediaMs - 1;
  return {
    firstText,
    secondText,
    secondAtMediaMs: Math.max(transcriptLine.atMediaMs + 1, Math.min(guessedAtMediaMs, latestAtMediaMs)),
  };
}

/**
 * The line heard at a point: the last one whose time mark lies at or before it.
 *
 * @param transcriptLines The lines of one recording, sorted by their time mark.
 * @param positionMediaMs The point, in ms from the start of the file.
 * @returns `null` before the first line.
 */
export function findTranscriptLineAtPosition<TranscriptLine extends Pick<TranscriptLineView, "atMediaMs">>(
  transcriptLines: readonly TranscriptLine[],
  positionMediaMs: number,
): TranscriptLine | null {
  let lowIndex = 0;
  let highIndex = transcriptLines.length - 1;
  let foundTranscriptLine: TranscriptLine | null = null;
  while (lowIndex <= highIndex) {
    const middleIndex = (lowIndex + highIndex) >> 1;
    const middleTranscriptLine = transcriptLines[middleIndex]!;
    if (middleTranscriptLine.atMediaMs <= positionMediaMs) {
      foundTranscriptLine = middleTranscriptLine;
      lowIndex = middleIndex + 1;
    } else highIndex = middleIndex - 1;
  }
  return foundTranscriptLine;
}

/**
 * How a point of a recording reads in the lines: the time of day with seconds (“10:40:25”) while the recording lies
 * on the time axis, else the point in the file (“8:22”).
 *
 * @param atMediaMs The point, in ms from the start of the file.
 */
export function formatTranscriptLineTime(source: Pick<SourceView, "startPlainDateTimeMs">, atMediaMs: number): string {
  return source.startPlainDateTimeMs === null
    ? formatDurationDigits(atMediaMs)
    : toPlainTimeString(source.startPlainDateTimeMs + atMediaMs);
}

/** The lines of one recording out of all lines of the session, sorted by their time mark. */
export function getTranscriptLinesOfRecording(
  transcriptLines: readonly TranscriptLineView[],
  sourceId: string,
): TranscriptLineView[] {
  return transcriptLines
    .filter((transcriptLine) => transcriptLine.sourceId === sourceId)
    .toSorted((a, b) => a.atMediaMs - b.atMediaMs);
}

/**
 * What leaving an edited line stores: exactly the fields that changed, the text as one paragraph without white space
 * around it. An emptied text is not stored (a line without text cannot be; deleting has its own button), and the time
 * mark never changes along.
 *
 * @param draft Speaker and text as they stand in the fields.
 * @returns `null` when nothing is to be stored.
 */
export function getTranscriptLinePatch(
  transcriptLine: Pick<TranscriptLineView, "speaker" | "text">,
  draft: { speaker: string; text: string },
): { speaker?: string; text?: string } | null {
  const speaker = draft.speaker.trim();
  const text = toOneParagraph(draft.text).trim();
  const patch: { speaker?: string; text?: string } = {};
  if (speaker !== transcriptLine.speaker) patch.speaker = speaker;
  if (text !== "" && text !== transcriptLine.text) patch.text = text;
  return Object.keys(patch).length > 0 ? patch : null;
}
