/**
 * Which transcript line is being edited (“Zeile in Arbeit”) and how one gets from one to the next. Every way of
 * taking a line up or finishing it goes through `editTranscriptLine`, so the line that was open is stored first. The id
 * of the edited line itself lives in the room's store (`editedTranscriptLineId`); this file holds what belongs to the
 * open editor and is no state to draw from: its draft, and where the text cursor is to stand. Texts that are not
 * stored yet are in `unsavedTranscriptLineEdits.ts`.
 */
import type { MouseEvent } from "react";
import { focusByAttribute, NEW_TRANSCRIPT_LINE_TEXT_FIELD_ATTRIBUTE } from "../../textFields/focusTargets.ts";
import { transcription } from "../../store.ts";

/** What the open editor tells about its draft. */
interface EditedTranscriptLineDraft {
  /** Stores what changed as the line is left; an unchanged imported line then counts as read. */
  save: () => void;
  /** Stores what changed while the line stays in work; does nothing for an unchanged line. */
  saveChangesSoFar: () => void;
  hasChanges: () => boolean;
}

/**
 * The draft of the open editor; `null` while none is open, or while a change of the line deals with the draft itself.
 */
let editedTranscriptLineDraft: EditedTranscriptLineDraft | null = null;
/** Where the text cursor is to stand in the editor that opens next: an index into the text, `null` for its end. */
let nextCaret: { transcriptLineId: string; caretIndex: number | null } | null = null;
/** The recording whose lines are on the screen; `null` while the room shows something else, or another room is open. */
let shownSourceId: string | null = null;

/** “fertig” (Esc): stores the edited line and puts the focus back into the row for new lines. */
export function finishTranscriptLineEdit(): void {
  editTranscriptLine(null);
  focusByAttribute(NEW_TRANSCRIPT_LINE_TEXT_FIELD_ATTRIBUTE);
}

/**
 * Stores what the edited line holds so far and leaves it in work: for the moment the window goes to the background
 * (Zuri, 26.12.2026) or a dialog opens over the room, so that what is typed is in the project whatever happens
 * meanwhile, and one types on where one was. Does nothing while no line is in work or a change deals with the draft
 * itself.
 */
export function saveEditedTranscriptLineChangesSoFar(): void {
  editedTranscriptLineDraft?.saveChangesSoFar();
}

/** The editor that has just opened hands over its draft. There is one editor at a time; the next one replaces it. */
export function setEditedTranscriptLineDraft(transcriptLineDraft: EditedTranscriptLineDraft): void {
  editedTranscriptLineDraft = transcriptLineDraft;
}

/** The lines of a recording are on the screen, or (`null`) no longer. */
export function setShownRecordingOfTranscriptLines(sourceId: string | null): void {
  shownSourceId = sourceId;
}

/**
 * Takes a line up for editing, or finishes editing (`null`). The line that was open is stored first if it changed.
 *
 * @param caretIndex Where the text cursor is to stand, as an index into the line's text; `null`: at its end.
 */
export function editTranscriptLine(transcriptLineId: string | null, caretIndex: number | null = null): void {
  if (transcriptLineId === transcription.get().editedTranscriptLineId) return;
  editedTranscriptLineDraft?.save();
  showTranscriptLineEditor(transcriptLineId, caretIndex);
}

/**
 * Opens the editor of a line (or none) without storing the one that was open: for when its draft is already dealt
 * with (the line was split or deleted).
 */
export function showTranscriptLineEditor(transcriptLineId: string | null, caretIndex: number | null = null): void {
  editedTranscriptLineDraft = null;
  nextCaret = transcriptLineId === null ? null : { transcriptLineId, caretIndex };
  transcription.send({ type: "editTranscriptLine", transcriptLineId });
}

/**
 * Opens the editor of a line again whose text could not be stored, if that takes nothing away: the line's recording is
 * on the screen, and no other line has changes in work.
 *
 * @returns Whether the editor is open now; if not, the text has to be pointed to in another way.
 */
export function reopenTranscriptLineEditor(sourceId: string, transcriptLineId: string): boolean {
  if (sourceId !== shownSourceId) return false;
  if (transcription.get().editedTranscriptLineId === transcriptLineId) return true;
  if (editedTranscriptLineDraft?.hasChanges()) return false;
  editTranscriptLine(transcriptLineId);
  return true;
}

/**
 * Keeps the text cursor in the line in work while the pointer presses something that only acts on the playback: one
 * listens to the place again and then sets “Zeit hierher”. For `onMouseDown`; does nothing while no line is in work.
 */
export function keepTranscriptLineInWorkOnPress(event: MouseEvent): void {
  if (transcription.get().editedTranscriptLineId !== null) event.preventDefault();
}

/**
 * Runs a change that deals with the draft of the edited line itself (splitting, deleting): leaving the line meanwhile
 * must not store the draft over it. If the change fails, the draft is as it was: still in the editor, or stored now if
 * the line has been left.
 */
export async function runWithTranscriptLineDraftHeld<Result>(
  transcriptLineId: string,
  change: () => Promise<Result>,
): Promise<Result> {
  const heldDraft = editedTranscriptLineDraft;
  editedTranscriptLineDraft = null;
  try {
    return await change();
  } catch (error) {
    if (transcription.get().editedTranscriptLineId === transcriptLineId) editedTranscriptLineDraft = heldDraft;
    else heldDraft?.save();
    throw error;
  }
}

/**
 * Where the text cursor is to stand in the editor of a line as it opens.
 *
 * @returns An index into the text; `null` for its end.
 */
export function getNextCaretIndex(transcriptLineId: string): number | null {
  return nextCaret?.transcriptLineId === transcriptLineId ? nextCaret.caretIndex : null;
}
