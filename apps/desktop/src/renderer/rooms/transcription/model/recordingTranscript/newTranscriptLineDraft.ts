/**
 * Pure rules for the line being written in the row at the bottom (“Eingabezeile”): when its time mark freezes, how a
 * speaker label typed in front moves into the speaker field and back, which line Enter creates, and how the text of a
 * line that could not be created comes back.
 */
import type { NewTranscriptLineDraft } from "../transcriptionPlace.ts";
import { parseLeadingSpeaker, toOneParagraph } from "../transcriptLines.ts";

/** A line as `addTranscriptLine` takes it. */
export interface NewTranscriptLine {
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

/** The draft of a recording nobody has typed in yet. */
export const EMPTY_NEW_TRANSCRIPT_LINE_DRAFT: NewTranscriptLineDraft = { speaker: "", text: "", atMediaMs: null };

/**
 * The draft after its text was typed in. The time mark freezes with the first character (not at Enter), and runs along
 * again once the text is empty. White space alone counts as empty: Enter creates no line from it, and in the field it
 * is not seen, so nobody would know what holds the mark. A speaker label typed in front (“B1: ”) moves into the
 * speaker field.
 *
 * @param nextAtMediaMs The time mark a line begun right now gets (`getNewTranscriptLineAtMediaMs`).
 * @returns The new draft and, if a label has just moved, which (`movedSpeaker`, else `null`).
 */
export function getNewTranscriptLineDraftWithText(
  newTranscriptLineDraft: NewTranscriptLineDraft,
  typedText: string,
  nextAtMediaMs: number,
): { newTranscriptLineDraft: NewTranscriptLineDraft; movedSpeaker: MovedSpeaker | null } {
  if (typedText.trim() === "")
    return {
      newTranscriptLineDraft: { ...newTranscriptLineDraft, text: typedText, atMediaMs: null },
      movedSpeaker: null,
    };
  const atMediaMs = newTranscriptLineDraft.atMediaMs ?? nextAtMediaMs;
  const leadingSpeaker = parseLeadingSpeaker(typedText);
  if (!leadingSpeaker)
    return { newTranscriptLineDraft: { ...newTranscriptLineDraft, text: typedText, atMediaMs }, movedSpeaker: null };
  return {
    newTranscriptLineDraft: { speaker: leadingSpeaker.speaker, text: leadingSpeaker.text, atMediaMs },
    movedSpeaker: { speaker: leadingSpeaker.speaker, previousSpeaker: newTranscriptLineDraft.speaker },
  };
}

/**
 * The draft after Backspace directly behind a label that has just moved: the label stands in the text again (“B1:”,
 * without the space, so it does not move once more) and the speaker field shows what it showed before.
 */
export function getNewTranscriptLineDraftWithSpeakerReturned(
  newTranscriptLineDraft: NewTranscriptLineDraft,
  movedSpeaker: MovedSpeaker,
): NewTranscriptLineDraft {
  return {
    ...newTranscriptLineDraft,
    speaker: movedSpeaker.previousSpeaker,
    text: `${movedSpeaker.speaker}:${newTranscriptLineDraft.text}`,
  };
}

/**
 * The line Enter creates from the draft: its text as one paragraph without white space around it, its time mark the
 * frozen one.
 *
 * @param nextAtMediaMs The time mark a line begun right now gets, for a draft whose time mark is not frozen.
 * @returns `null` while there is no text.
 */
export function getNewTranscriptLine(
  newTranscriptLineDraft: NewTranscriptLineDraft,
  nextAtMediaMs: number,
): NewTranscriptLine | null {
  const text = toOneParagraph(newTranscriptLineDraft.text).trim();
  if (!text) return null;
  return {
    atMediaMs: newTranscriptLineDraft.atMediaMs ?? nextAtMediaMs,
    speaker: newTranscriptLineDraft.speaker.trim(),
    text,
  };
}

/** The draft after Enter created its line: empty, the time runs along again, the speaker stays for the next line. */
export function getNewTranscriptLineDraftAfterTranscriptLine(
  newTranscriptLineDraft: NewTranscriptLineDraft,
): NewTranscriptLineDraft {
  return { speaker: newTranscriptLineDraft.speaker, text: "", atMediaMs: null };
}

/**
 * The draft after a line could not be created: its text is back in the field, in front of what was typed meanwhile,
 * with the earlier of the two time marks. A space follows it, so that what is typed next does not stick to it.
 *
 * @param earlierFailedTranscriptLines The lines whose text came back before this one, oldest first: when several lines
 *   typed in quick succession fail, their texts stand in the order they were typed.
 */
export function getNewTranscriptLineDraftWithFailedTranscriptLine(
  newTranscriptLineDraft: NewTranscriptLineDraft,
  failedTranscriptLine: NewTranscriptLine,
  earlierFailedTranscriptLines: readonly NewTranscriptLine[] = [],
): NewTranscriptLineDraft {
  let returnedText = "";
  for (const { text } of earlierFailedTranscriptLines) {
    if (newTranscriptLineDraft.text.startsWith(`${returnedText}${text} `)) returnedText += `${text} `;
  }
  const typedText = newTranscriptLineDraft.text.slice(returnedText.length).trimStart();
  return {
    ...newTranscriptLineDraft,
    text: `${returnedText}${failedTranscriptLine.text} ${typedText}`,
    atMediaMs: Math.min(
      failedTranscriptLine.atMediaMs,
      newTranscriptLineDraft.atMediaMs ?? failedTranscriptLine.atMediaMs,
    ),
  };
}

/** Whether the text of a line that could not be created still stands in the draft as it came back. */
export function hasTextOfFailedTranscriptLine(
  newTranscriptLineDraft: NewTranscriptLineDraft,
  failedTranscriptLine: NewTranscriptLine,
): boolean {
  return getIndexOfFailedText(newTranscriptLineDraft, failedTranscriptLine) !== -1;
}

/**
 * The draft after a line that could not be created was created after all (“Erneut versuchen”): its text, which had come
 * back into the field, goes again; what was typed besides it stays, with the time mark the draft has.
 */
export function getNewTranscriptLineDraftWithoutFailedTranscriptLine(
  newTranscriptLineDraft: NewTranscriptLineDraft,
  failedTranscriptLine: NewTranscriptLine,
): NewTranscriptLineDraft {
  const failedTextIndex = getIndexOfFailedText(newTranscriptLineDraft, failedTranscriptLine);
  if (failedTextIndex === -1) return newTranscriptLineDraft;
  const textBefore = newTranscriptLineDraft.text.slice(0, failedTextIndex);
  const textBehind = newTranscriptLineDraft.text.slice(failedTextIndex + failedTranscriptLine.text.length).trimStart();
  const text = textBefore + textBehind;
  return text.trim() ? { ...newTranscriptLineDraft, text } : { ...newTranscriptLineDraft, text: "", atMediaMs: null };
}

/** Where the text of a failed line stands in the draft as words of its own; -1 when it does not. */
function getIndexOfFailedText(newTranscriptLineDraft: NewTranscriptLineDraft, failedTranscriptLine: NewTranscriptLine) {
  return ` ${newTranscriptLineDraft.text} `.indexOf(` ${failedTranscriptLine.text} `);
}
