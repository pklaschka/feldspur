/**
 * Stored notes that stand as fields, by the note's id: what is typed and set lives here until the project has it, so a
 * save that fails loses nothing, even if another note or another recording was opened meanwhile. A note has its fields
 * open exactly as long as it has an entry here.
 */
import { createRoomStore } from "../../../platform/index.ts";
import { isSameNoteDraft, type SourceNoteDraft } from "./newNoteDrafts.ts";

/** A note being changed. */
export interface NoteEdit {
  draft: SourceNoteDraft;
  /** The stored note the draft was made on; once the project holds another (undo), the draft is out of date. */
  savedDraft: SourceNoteDraft;
}

/** What becomes of a note's fields once their content is stored: whether they close, and who has the focus then. */
const AFTER_NOTE_SAVING = {
  /** They stay open, unless another note was opened meanwhile. */
  stay: { closes: false, returnsFocus: false },
  /** They close. */
  close: { closes: true, returnsFocus: false },
  /** They close, and the note's text takes the focus back: they were closed by key. */
  closeWithFocus: { closes: true, returnsFocus: true },
} as const satisfies Record<string, { closes: boolean; returnsFocus: boolean }>;

/** What becomes of a note's fields once stored: a key of `AFTER_NOTE_SAVING`. */
export type AfterNoteSaving = keyof typeof AFTER_NOTE_SAVING;

/** The notes being changed. */
interface NoteEditsState {
  editByNoteId: Record<string, NoteEdit>;
  /** The note opened last; its fields take the focus as they appear. `null` once the recording was left. */
  openedNoteId: string | null;
  /** The note whose fields were just closed by key: its text takes the focus. */
  refocusedNoteId: string | null;
}

/** What can happen to them. */
type NoteEditsEvent =
  /** A click on a note's text. Fields of other notes in which nothing was changed close. */
  | { type: "openNote"; noteId: string; savedDraft: SourceNoteDraft }
  | { type: "changeNote"; noteId: string; edit: NoteEdit }
  /** The project holds what was sent. A text typed on meanwhile keeps the fields open. */
  | {
      type: "noteSaved";
      noteId: string;
      sentDraft: SourceNoteDraft;
      savedDraft: SourceNoteDraft;
      afterSaving: AfterNoteSaving;
    }
  /** The fields close without storing: Esc, or the note is gone. */
  | { type: "closeNote"; noteId: string; returnsFocus: boolean }
  /** The recording was left: unchanged fields close, and none that appear later take the focus. */
  | { type: "leaveRecording" };

/** Closes the fields in which nothing was changed. */
function closeUnchanged(state: NoteEditsState): void {
  for (const [noteId, { draft, savedDraft }] of Object.entries(state.editByNoteId)) {
    if (isSameNoteDraft(draft, savedDraft)) delete state.editByNoteId[noteId];
  }
}

/** The store of the notes being changed; cleared when the session switches. */
export const noteEdits = createRoomStore<NoteEditsState, NoteEditsEvent>(
  "transcription/noteEdits",
  { editByNoteId: {}, openedNoteId: null, refocusedNoteId: null },
  (state, event) => {
    switch (event.type) {
      case "openNote":
        closeUnchanged(state);
        state.editByNoteId[event.noteId] ??= { draft: event.savedDraft, savedDraft: event.savedDraft };
        state.openedNoteId = event.noteId;
        state.refocusedNoteId = null;
        break;
      case "changeNote":
        state.editByNoteId[event.noteId] = event.edit;
        break;
      case "noteSaved": {
        const edit = state.editByNoteId[event.noteId];
        if (!edit) break;
        const isTypedOn = !isSameNoteDraft(edit.draft, event.sentDraft);
        edit.savedDraft = event.savedDraft;
        if (isTypedOn) break;
        edit.draft = event.savedDraft;
        const { closes, returnsFocus } = AFTER_NOTE_SAVING[event.afterSaving];
        if (!closes && state.openedNoteId === event.noteId) break;
        delete state.editByNoteId[event.noteId];
        if (returnsFocus) state.refocusedNoteId = event.noteId;
        break;
      }
      case "closeNote":
        delete state.editByNoteId[event.noteId];
        if (event.returnsFocus) state.refocusedNoteId = event.noteId;
        break;
      case "leaveRecording":
        closeUnchanged(state);
        state.openedNoteId = null;
        state.refocusedNoteId = null;
    }
  },
);
