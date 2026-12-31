import { useState, type RefObject } from "react";
import { flushSync } from "react-dom";
import { selectSearchedPlace } from "../../textFields/SearchedText.tsx";
import { findSearchHitInOtherEntryMode, type SearchHitInOtherEntryMode } from "./searchHitInOtherEntryMode.ts";
import type { DiaryEntryDraftHandle } from "./useDiaryEntryDraft.ts";

/**
 * What `useSearchHitInOtherEntryMode` gives the fields: the hit, and the two ways of changing the draft that end its
 * note.
 */
interface SearchHitInOtherEntryModeHandle extends Pick<DiaryEntryDraftHandle, "changeText" | "chooseDiaryEntryMode"> {
  /** The hit to show in the note; `null` for no note. */
  searchHitInOtherEntryMode: SearchHitInOtherEntryMode | null;
  /** Chooses the entry mode that holds the hit and selects the word in its text. */
  chooseEntryModeOfSearchHit: (searchHit: SearchHitInOtherEntryMode) => void;
}

/**
 * The search hit that the diary transcription sheet does not show, for as long as its note is of use: the marks of a
 * hit end with the next key or press anywhere, but the note stays until the text is typed on or an entry mode is
 * chosen, so its button can be reached.
 *
 * @param searchQuery What was searched for (`useSearchQueryAt`); `null` while no hit in this entry is open.
 * @param textRef The field with the text of the chosen entry mode.
 */
export function useSearchHitInOtherEntryMode(
  draftHandle: DiaryEntryDraftHandle,
  searchQuery: string | null,
  textRef: RefObject<HTMLTextAreaElement | null>,
): SearchHitInOtherEntryModeHandle {
  const [previousSearchQuery, setPreviousSearchQuery] = useState<string | null>(null);
  const [openedSearchQuery, setOpenedSearchQuery] = useState<string | null>(null);
  // Set while rendering, not in an effect: the note belongs to the same picture as the hit.
  if (searchQuery !== previousSearchQuery) {
    setPreviousSearchQuery(searchQuery);
    if (searchQuery !== null) setOpenedSearchQuery(searchQuery);
  }
  const chooseDiaryEntryMode: DiaryEntryDraftHandle["chooseDiaryEntryMode"] = (diaryEntryMode) => {
    setOpenedSearchQuery(null);
    draftHandle.chooseDiaryEntryMode(diaryEntryMode);
  };
  return {
    searchHitInOtherEntryMode:
      openedSearchQuery === null ? null : findSearchHitInOtherEntryMode(draftHandle.draft, openedSearchQuery),
    changeText: (draftTextField, text) => {
      setOpenedSearchQuery(null);
      draftHandle.changeText(draftTextField, text);
    },
    chooseDiaryEntryMode,
    chooseEntryModeOfSearchHit: (searchHit) => {
      // At once: the field has to show the other text before the word can be selected in it.
      flushSync(() => chooseDiaryEntryMode(searchHit.diaryEntryTextMode));
      if (textRef.current) selectSearchedPlace(textRef.current, searchHit.searchQuery);
    },
  };
}
