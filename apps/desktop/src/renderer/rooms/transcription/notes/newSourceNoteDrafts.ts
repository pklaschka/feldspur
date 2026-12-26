/**
 * New notes that are being written, by the recording they belong to: kept while the session is open, so a note begun
 * on one recording is still there after a look at another. A recording with a draft shows the fields for a new note
 * instead of the link “Notiz, auf Wunsch mit Zeitspanne”.
 */
import { askBeforeLosingText, createRoomStore } from "../../../platform/index.ts";
import { WHOLE_FILE_RANGE, type SourceNoteRange } from "./sourceNoteRange.ts";

/** What is typed and set for a note but not stored yet. */
export interface SourceNoteDraft extends SourceNoteRange {
  text: string;
}

/** The new notes being written. */
interface NewSourceNoteDraftsState {
  /** The draft by the recording's id; no entry: no new note is open there. */
  draftBySourceId: Record<string, SourceNoteDraft>;
  /**
   * The user just opened or closed a new note, so what appears takes the focus: the text field, or the link that is
   * back in its place. False for a draft met again on coming back to its recording.
   */
  takesFocus: boolean;
}

/** What can happen to them. */
type NewSourceNoteDraftsEvent =
  /**
   * A new note is opened, starting at `fromMediaMs` (`null`: no start set). If one is open there already, its text
   * stays and only a start that is given is taken over.
   */
  | { type: "openNewSourceNote"; sourceId: string; fromMediaMs: number | null }
  /** Text or range of the new note changed. */
  | { type: "changeNewSourceNote"; sourceId: string; draft: SourceNoteDraft }
  /** The new note was given up. */
  | { type: "closeNewSourceNote"; sourceId: string }
  /**
   * The new note was stored. A text typed on meanwhile stays; `isShown`: the fields still stand on the page, so the
   * link that comes back takes the focus.
   */
  | { type: "newSourceNoteStored"; sourceId: string; storedDraft: SourceNoteDraft; isShown: boolean }
  /** The recording was left: nothing that appears later takes the focus on this account. */
  | { type: "releaseFocus" };

/** The store of the new notes being written; cleared when the session switches. */
export const newSourceNoteDrafts = createRoomStore<NewSourceNoteDraftsState, NewSourceNoteDraftsEvent>(
  "transcription/newSourceNoteDrafts",
  { draftBySourceId: {}, takesFocus: false },
  (state, event) => {
    switch (event.type) {
      case "openNewSourceNote": {
        const openDraft = state.draftBySourceId[event.sourceId] ?? { ...WHOLE_FILE_RANGE, text: "" };
        if (event.fromMediaMs !== null) Object.assign(openDraft, { fromMediaMs: event.fromMediaMs, toMediaMs: null });
        state.draftBySourceId[event.sourceId] = openDraft;
        state.takesFocus = true;
        break;
      }
      case "changeNewSourceNote":
        state.draftBySourceId[event.sourceId] = event.draft;
        break;
      case "closeNewSourceNote":
        delete state.draftBySourceId[event.sourceId];
        state.takesFocus = true;
        break;
      case "newSourceNoteStored": {
        const openDraft = state.draftBySourceId[event.sourceId];
        if (!openDraft || !isSameSourceNoteDraft(openDraft, event.storedDraft)) break;
        delete state.draftBySourceId[event.sourceId];
        state.takesFocus = event.isShown;
        break;
      }
      case "releaseFocus":
        state.takesFocus = false;
    }
  },
);

// A note begun is stored only when the person says so.
askBeforeLosingText(() =>
  Object.values(newSourceNoteDrafts.get().draftBySourceId).some((draft) => draft.text.trim() !== ""),
);

/** Whether two drafts have the same text and the same range. */
export function isSameSourceNoteDraft(one: SourceNoteDraft, other: SourceNoteDraft): boolean {
  return one.text === other.text && one.fromMediaMs === other.fromMediaMs && one.toMediaMs === other.toMediaMs;
}
