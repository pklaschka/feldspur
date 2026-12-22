/**
 * Which transcript line is being edited (“Zeile in Arbeit”) and how one gets from one to the next. Every way of
 * taking a line up or finishing it goes through `editTranscriptLine`, so the line that was open is stored first. The id of the
 * edited line itself lives in the room's store (`editedTranscriptLineId`); this file holds what belongs to the open editor and
 * is no state to draw from: its way to store, where the text cursor is to stand, and the text of an edit that failed.
 */
import { focusByAttribute, NEW_TRANSCRIPT_LINE_TEXT_FIELD_ATTRIBUTE } from "../focusTargets.ts";
import { transcription } from "../store.ts";

/** An edit that could not be stored: what stood in the fields, and why it failed. */
export interface FailedTranscriptLineEdit {
  speaker: string;
  text: string;
  error: unknown;
}

/** Stores the draft of the open editor if it changed; `null` while no editor is open. */
let saveEditedTranscriptLine: (() => void) | null = null;
/** Where the text cursor is to stand in the editor that opens next: an index into the text, `null` for its end. */
let nextCaret: { transcriptLineId: string; caretIndex: number | null } | null = null;
/** Edits that failed, by the line's id, until the line that opened again is left. */
const failedTranscriptLineEditByTranscriptLineId = new Map<string, FailedTranscriptLineEdit>();

/**
 * The editor that has just opened says how its draft is stored when the line is left. There is one editor at a time;
 * the next one takes the place of this one.
 */
export function setEditedTranscriptLineSave(save: () => void): void {
  saveEditedTranscriptLine = save;
}

/**
 * Takes a line up for editing, or finishes editing (`null`). The line that was open is stored first if it changed.
 *
 * @param caretIndex Where the text cursor is to stand, as an index into the line's text; `null`: at its end.
 */
export function editTranscriptLine(transcriptLineId: string | null, caretIndex: number | null = null): void {
  if (transcriptLineId === transcription.get().editedTranscriptLineId) return;
  saveEditedTranscriptLine?.();
  showTranscriptLineEditor(transcriptLineId, caretIndex);
}

/**
 * Opens the editor of a line (or none) without storing the one that was open: for when its draft is already dealt
 * with (the line was split or deleted).
 */
export function showTranscriptLineEditor(transcriptLineId: string | null, caretIndex: number | null = null): void {
  saveEditedTranscriptLine = null;
  // Whatever failed before on the line that is left has had its second chance by now.
  failedTranscriptLineEditByTranscriptLineId.clear();
  nextCaret = transcriptLineId === null ? null : { transcriptLineId, caretIndex };
  transcription.send({ type: "editTranscriptLine", transcriptLineId });
}

/** “fertig” (Esc): stores the edited line and puts the focus back into the row for new lines. */
export function finishTranscriptLineEdit(): void {
  editTranscriptLine(null);
  focusByAttribute(NEW_TRANSCRIPT_LINE_TEXT_FIELD_ATTRIBUTE);
}

/**
 * Where the text cursor is to stand in the editor of a line as it opens.
 *
 * @returns An index into the text; `null` for its end.
 */
export function getNextCaretIndex(transcriptLineId: string): number | null {
  return nextCaret?.transcriptLineId === transcriptLineId ? nextCaret.caretIndex : null;
}

/** An edit could not be stored: the line opens again with what stood in its fields and the reason. */
export function reopenFailedTranscriptLineEdit(
  transcriptLineId: string,
  failedTranscriptLineEdit: FailedTranscriptLineEdit,
): void {
  editTranscriptLine(transcriptLineId);
  failedTranscriptLineEditByTranscriptLineId.set(transcriptLineId, failedTranscriptLineEdit);
}

/** The failed edit of a line, for the editor that opens again; forgotten as the line is left. */
export function findFailedTranscriptLineEdit(transcriptLineId: string): FailedTranscriptLineEdit | null {
  return failedTranscriptLineEditByTranscriptLineId.get(transcriptLineId) ?? null;
}
