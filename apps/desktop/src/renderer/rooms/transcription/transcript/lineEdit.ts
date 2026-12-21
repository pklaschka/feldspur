/**
 * Which transcript line is being edited (“Zeile in Arbeit”) and how one gets from one to the next. Every way of
 * taking a line up or finishing it goes through `editLine`, so the line that was open is stored first. The id of the
 * edited line itself lives in the room's store (`editedLineId`); this file holds what belongs to the open editor and
 * is no state to draw from: its way to store, where the text cursor is to stand, and the text of an edit that failed.
 */
import { focusByAttribute, NEW_LINE_TEXT_FIELD_ATTRIBUTE } from "../focusTargets.ts";
import { transcription } from "../store.ts";

/** Marks the text of each own line in the list by the line's id: where the focus goes after a line was deleted. */
export const LINE_TEXT_ATTRIBUTE = "data-line-text";

/** An edit that could not be stored: what stood in the fields, and why it failed. */
export interface FailedLineEdit {
  speaker: string;
  text: string;
  error: unknown;
}

/** Stores the draft of the open editor if it changed; `null` while no editor is open. */
let saveEditedLine: (() => void) | null = null;
/** Where the text cursor is to stand in the editor that opens next: an index into the text, `null` for its end. */
let nextCaret: { lineId: string; caretIndex: number | null } | null = null;
/** Edits that failed, by the line's id, until the editor that opens again has taken them. */
const failedLineEditByLineId = new Map<string, FailedLineEdit>();

/**
 * The editor that has just opened says how its draft is stored when the line is left. There is one editor at a time;
 * the next one takes the place of this one.
 */
export function setEditedLineSave(save: () => void): void {
  saveEditedLine = save;
}

/**
 * Takes a line up for editing, or finishes editing (`null`). The line that was open is stored first if it changed.
 *
 * @param caretIndex Where the text cursor is to stand, as an index into the line's text; `null`: at its end.
 */
export function editLine(lineId: string | null, caretIndex: number | null = null): void {
  if (lineId === transcription.get().editedLineId) return;
  saveEditedLine?.();
  showLineEditor(lineId, caretIndex);
}

/**
 * Opens the editor of a line (or none) without storing the one that was open: for when its draft is already dealt
 * with (the line was split or deleted).
 */
export function showLineEditor(lineId: string | null, caretIndex: number | null = null): void {
  saveEditedLine = null;
  nextCaret = lineId === null ? null : { lineId, caretIndex };
  transcription.send({ type: "editLine", lineId });
}

/** “fertig” (Esc): stores the edited line and puts the focus back into the row for new lines. */
export function finishLineEdit(): void {
  editLine(null);
  focusByAttribute(NEW_LINE_TEXT_FIELD_ATTRIBUTE);
}

/**
 * Where the text cursor is to stand in the editor of a line as it opens; asked once.
 *
 * @returns An index into the text; `null` for its end.
 */
export function takeNextCaretIndex(lineId: string): number | null {
  const caretIndex = nextCaret?.lineId === lineId ? nextCaret.caretIndex : null;
  nextCaret = null;
  return caretIndex;
}

/** An edit could not be stored: the line opens again with what stood in its fields and the reason. */
export function reopenFailedLineEdit(lineId: string, failedLineEdit: FailedLineEdit): void {
  failedLineEditByLineId.set(lineId, failedLineEdit);
  editLine(lineId);
}

/** The failed edit of a line, for the editor that opens again; asked once. */
export function takeFailedLineEdit(lineId: string): FailedLineEdit | null {
  const failedLineEdit = failedLineEditByLineId.get(lineId) ?? null;
  failedLineEditByLineId.delete(lineId);
  return failedLineEdit;
}
