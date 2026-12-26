/**
 * Stored notes that stand as fields, by the note's id: what is typed and set lives here until the project has it, so a
 * save that fails loses nothing, even if another note or another recording was opened meanwhile. A note has its fields
 * open exactly as long as it has an entry here.
 */
import { askBeforeLosingText, createRoomStore } from "../../../platform/index.ts";
import { isSameSourceNoteDraft, type SourceNoteDraft } from "./newSourceNoteDrafts.ts";

/** A note being changed. */
export interface SourceNoteEdit {
  draft: SourceNoteDraft;
  /** The stored note the draft was made on; once the project holds another (undo), the draft is out of date. */
  savedDraft: SourceNoteDraft;
}

/** The notes being changed. */
interface SourceNoteEditsState {
  editBySourceNoteId: Record<string, SourceNoteEdit>;
  /** The note opened last; its fields take the focus as they appear. `null` once the recording was left. */
  openedSourceNoteId: string | null;
  /** The note whose fields were just closed by key: its text takes the focus. */
  refocusedSourceNoteId: string | null;
}

/** What can happen to them. */
type SourceNoteEditsEvent =
  /** A click on a note's text. Fields of other notes in which nothing was changed close. */
  | { type: "openSourceNote"; sourceNoteId: string; savedDraft: SourceNoteDraft }
  | { type: "changeSourceNote"; sourceNoteId: string; edit: SourceNoteEdit }
  /** The project holds what was sent. A text typed on meanwhile keeps the fields open. */
  | {
      type: "sourceNoteSaved";
      sourceNoteId: string;
      sentDraft: SourceNoteDraft;
      savedDraft: SourceNoteDraft;
      afterSaving: AfterSourceNoteSaving;
    }
  /** The fields close without storing: Esc, or the note is gone. */
  | { type: "closeSourceNote"; sourceNoteId: string; returnsFocus: boolean }
  /** The recording was left: unchanged fields close, and none that appear later take the focus. */
  | { type: "leaveRecording" };

/** What becomes of a note's fields once their content is stored: whether they close, and who has the focus then. */
const AFTER_SOURCE_NOTE_SAVING = {
  /** They stay open, unless another note was opened meanwhile. */
  stay: { closes: false, returnsFocus: false },
  /** They close. */
  close: { closes: true, returnsFocus: false },
  /** They close, and the note's text takes the focus back: they were closed by key. */
  closeWithFocus: { closes: true, returnsFocus: true },
} as const satisfies Record<string, { closes: boolean; returnsFocus: boolean }>;

/** What becomes of a note's fields once stored: a key of `AFTER_SOURCE_NOTE_SAVING`. */
export type AfterSourceNoteSaving = keyof typeof AFTER_SOURCE_NOTE_SAVING;

/** The store of the notes being changed; cleared when the session switches. */
export const sourceNoteEdits = createRoomStore<SourceNoteEditsState, SourceNoteEditsEvent>(
  "transcription/sourceNoteEdits",
  { editBySourceNoteId: {}, openedSourceNoteId: null, refocusedSourceNoteId: null },
  (state, event) => {
    switch (event.type) {
      case "openSourceNote":
        closeUnchanged(state);
        state.editBySourceNoteId[event.sourceNoteId] ??= { draft: event.savedDraft, savedDraft: event.savedDraft };
        state.openedSourceNoteId = event.sourceNoteId;
        state.refocusedSourceNoteId = null;
        break;
      case "changeSourceNote":
        state.editBySourceNoteId[event.sourceNoteId] = event.edit;
        break;
      case "sourceNoteSaved": {
        const edit = state.editBySourceNoteId[event.sourceNoteId];
        if (!edit) break;
        const isTypedOn = !isSameSourceNoteDraft(edit.draft, event.sentDraft);
        edit.savedDraft = event.savedDraft;
        if (isTypedOn) break;
        edit.draft = event.savedDraft;
        const { closes, returnsFocus } = AFTER_SOURCE_NOTE_SAVING[event.afterSaving];
        if (!closes && state.openedSourceNoteId === event.sourceNoteId) break;
        delete state.editBySourceNoteId[event.sourceNoteId];
        if (returnsFocus) state.refocusedSourceNoteId = event.sourceNoteId;
        break;
      }
      case "closeSourceNote":
        delete state.editBySourceNoteId[event.sourceNoteId];
        if (event.returnsFocus) state.refocusedSourceNoteId = event.sourceNoteId;
        break;
      case "leaveRecording":
        closeUnchanged(state);
        state.openedSourceNoteId = null;
        state.refocusedSourceNoteId = null;
    }
  },
);

// A change that failed after its recording was left; a text emptied altogether is none (`SourceNoteEditor`).
askBeforeLosingText(() =>
  Object.values(sourceNoteEdits.get().editBySourceNoteId).some(
    ({ draft, savedDraft }) => draft.text.trim() !== "" && !isSameSourceNoteDraft(draft, savedDraft),
  ),
);

/** Closes the fields in which nothing was changed. */
function closeUnchanged(state: SourceNoteEditsState): void {
  for (const [sourceNoteId, { draft, savedDraft }] of Object.entries(state.editBySourceNoteId)) {
    if (isSameSourceNoteDraft(draft, savedDraft)) delete state.editBySourceNoteId[sourceNoteId];
  }
}
