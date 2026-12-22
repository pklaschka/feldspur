/**
 * Pure rules for the line being written in the row at the bottom (“Eingabezeile”): when its time mark freezes, how a
 * speaker label typed in front moves into the speaker field and back, which line Enter creates, and how the text of a
 * line that could not be created comes back. Tested in `apps/desktop/test/room-transcription-new-line-draft.test.ts`.
 */
import type { NewLineDraft } from "../store.ts";
import { takeLeadingSpeaker, toOneParagraph } from "./lines.ts";

/** The draft of a recording nobody has typed in yet. */
export const EMPTY_NEW_LINE_DRAFT: NewLineDraft = { speaker: "", text: "", atMediaMs: null };

/** A line as `addTranscriptLine` takes it. */
export interface NewLine {
  /** The time mark, in ms from the start of the file. */
  atMediaMs: number;
  speaker: string;
  text: string;
}

/** A speaker label that has just moved from the text into the speaker field, and what stood there before. */
export interface MovedSpeaker {
  speaker: string;
  previousSpeaker: string;
}

/**
 * The draft after its text was typed in. The time mark freezes at the point heard with the first character (not at
 * Enter), and runs along again once the text is empty. A speaker label typed in front (“B1: ”) moves into the speaker
 * field.
 *
 * @param positionMediaMs The point heard right now, in ms from the start of the file.
 * @returns The new draft and, if a label has just moved, which (`movedSpeaker`, else `null`).
 */
export function getNewLineDraftWithText(
  newLineDraft: NewLineDraft,
  typedText: string,
  positionMediaMs: number,
): { newLineDraft: NewLineDraft; movedSpeaker: MovedSpeaker | null } {
  if (typedText === "") return { newLineDraft: { ...newLineDraft, text: "", atMediaMs: null }, movedSpeaker: null };
  const atMediaMs = newLineDraft.atMediaMs ?? Math.round(positionMediaMs);
  const leadingSpeaker = takeLeadingSpeaker(typedText);
  if (!leadingSpeaker) return { newLineDraft: { ...newLineDraft, text: typedText, atMediaMs }, movedSpeaker: null };
  return {
    newLineDraft: { speaker: leadingSpeaker.speaker, text: leadingSpeaker.text, atMediaMs },
    movedSpeaker: { speaker: leadingSpeaker.speaker, previousSpeaker: newLineDraft.speaker },
  };
}

/**
 * The draft after Backspace directly behind a label that has just moved: the label stands in the text again (“B1:”,
 * without the space, so it does not move once more) and the speaker field shows what it showed before.
 */
export function getNewLineDraftWithSpeakerReturned(
  newLineDraft: NewLineDraft,
  movedSpeaker: MovedSpeaker,
): NewLineDraft {
  return {
    ...newLineDraft,
    speaker: movedSpeaker.previousSpeaker,
    text: `${movedSpeaker.speaker}:${newLineDraft.text}`,
  };
}

/**
 * The line Enter creates from the draft: its text as one paragraph without white space around it, its time mark the
 * frozen one.
 *
 * @param positionMediaMs The point heard right now, for a draft whose time mark is not frozen.
 * @returns `null` while there is no text.
 */
export function getNewLine(newLineDraft: NewLineDraft, positionMediaMs: number): NewLine | null {
  const text = toOneParagraph(newLineDraft.text).trim();
  if (!text) return null;
  return {
    atMediaMs: newLineDraft.atMediaMs ?? Math.round(positionMediaMs),
    speaker: newLineDraft.speaker.trim(),
    text,
  };
}

/** The draft after Enter created its line: empty, the time runs along again, the speaker stays for the next line. */
export function getNewLineDraftAfterLine(newLineDraft: NewLineDraft): NewLineDraft {
  return { speaker: newLineDraft.speaker, text: "", atMediaMs: null };
}

/**
 * The draft after a line could not be created: its text is back in the field. If more was typed meanwhile, the text
 * that came back stands in front of it, with the earlier of the two time marks.
 */
export function getNewLineDraftWithFailedLine(newLineDraft: NewLineDraft, failedLine: NewLine): NewLineDraft {
  if (!newLineDraft.text.trim()) return { ...newLineDraft, text: failedLine.text, atMediaMs: failedLine.atMediaMs };
  return {
    ...newLineDraft,
    text: `${failedLine.text} ${newLineDraft.text}`,
    atMediaMs: Math.min(failedLine.atMediaMs, newLineDraft.atMediaMs ?? failedLine.atMediaMs),
  };
}
