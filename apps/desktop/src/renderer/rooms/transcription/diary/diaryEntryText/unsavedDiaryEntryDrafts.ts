/**
 * What was typed in the diary transcription sheet and had not arrived in the project when the sheet was left: kept
 * while the session is open, so a save that fails on the way out loses nothing. The sheet opens with it again.
 */
import type { DiaryEntryView } from "../../../../../shared/api/index.ts";
import { askBeforeLosingText, createRoomStore } from "../../../../platform/index.ts";
import { getSavedDiaryEntryDraft, isSameDiaryEntryDraft, type DiaryEntryDraft } from "./diaryEntryDraft.ts";

/** A draft on its way to the project, or one that did not get there. */
export interface UnsavedDiaryEntryDraft {
  draft: DiaryEntryDraft;
  /** The entry mode was chosen by a click; “Nur Scan” then still counts as chosen. */
  isDiaryEntryModeChosen: boolean;
  /** What the project held as the sheet was left: a draft made on another state of the entry is out of date. */
  savedDraft: DiaryEntryDraft;
}

/** What can happen to the drafts. */
type UnsavedDiaryEntryDraftsEvent =
  /** A sheet was left with something the project does not hold yet. */
  | { type: "keepDraft"; diaryEntryId: string; unsavedDraft: UnsavedDiaryEntryDraft }
  /** The draft arrived, or its entry was deleted. */
  | { type: "forgetDraft"; diaryEntryId: string };

/** The store of these drafts, by the diary entry's id; cleared when the session switches. */
export const unsavedDiaryEntryDrafts = createRoomStore<
  { unsavedDraftByDiaryEntryId: Record<string, UnsavedDiaryEntryDraft> },
  UnsavedDiaryEntryDraftsEvent
>("transcription/unsavedDiaryEntryDrafts", { unsavedDraftByDiaryEntryId: {} }, (state, event) => {
  if (event.type === "keepDraft") state.unsavedDraftByDiaryEntryId[event.diaryEntryId] = event.unsavedDraft;
  else delete state.unsavedDraftByDiaryEntryId[event.diaryEntryId];
});

// The sheet was left and the save failed: the text is nowhere but here.
askBeforeLosingText(() => Object.keys(unsavedDiaryEntryDrafts.get().unsavedDraftByDiaryEntryId).length > 0);

/** The draft kept for an entry; `null` for none, and for one the project has moved on from since. */
export function findUnsavedDiaryEntryDraft(diaryEntry: DiaryEntryView): UnsavedDiaryEntryDraft | null {
  const unsavedDraft = unsavedDiaryEntryDrafts.get().unsavedDraftByDiaryEntryId[diaryEntry.id];
  if (!unsavedDraft) return null;
  return isSameDiaryEntryDraft(unsavedDraft.savedDraft, getSavedDiaryEntryDraft(diaryEntry)) ? unsavedDraft : null;
}
