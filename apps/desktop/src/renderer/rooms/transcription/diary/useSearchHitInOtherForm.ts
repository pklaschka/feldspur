import { useState, type RefObject } from "react";
import { flushSync } from "react-dom";
import { selectSearchedText } from "../SearchedText.tsx";
import { findSearchHitInOtherForm, type SearchHitInOtherForm } from "./searchHitInOtherForm.ts";
import type { DiaryEntryDraftHandle } from "./useDiaryEntryDraft.ts";

/** What `useSearchHitInOtherForm` gives the fields: the hit, and the two ways of changing the draft that end its note. */
interface SearchHitInOtherFormHandle extends Pick<DiaryEntryDraftHandle, "changeText" | "chooseDiaryEntryMode"> {
  /** The hit to show in the note; `null` for no note. */
  searchHitInOtherForm: SearchHitInOtherForm | null;
  /** Chooses the form that holds the hit and selects the word in its text. */
  chooseFormOfSearchHit: (searchHit: SearchHitInOtherForm) => void;
}

/**
 * The search hit that the diary transcription sheet does not show, for as long as its note is of use: the marks of a
 * hit end with the next key or press anywhere, but the note stays until the text is typed on or a form is chosen, so
 * its button can be reached.
 *
 * @param searchedText What was searched for (`useSearchedText`); `null` while no hit in this entry is open.
 * @param textRef The field with the text of the chosen form.
 */
export function useSearchHitInOtherForm(
  draftHandle: DiaryEntryDraftHandle,
  searchedText: string | null,
  textRef: RefObject<HTMLTextAreaElement | null>,
): SearchHitInOtherFormHandle {
  const [previousSearchedText, setPreviousSearchedText] = useState<string | null>(null);
  const [openedSearchedText, setOpenedSearchedText] = useState<string | null>(null);
  // Set while rendering, not in an effect: the note belongs to the same picture as the hit.
  if (searchedText !== previousSearchedText) {
    setPreviousSearchedText(searchedText);
    if (searchedText !== null) setOpenedSearchedText(searchedText);
  }
  const chooseDiaryEntryMode: DiaryEntryDraftHandle["chooseDiaryEntryMode"] = (diaryEntryMode) => {
    setOpenedSearchedText(null);
    draftHandle.chooseDiaryEntryMode(diaryEntryMode);
  };
  return {
    searchHitInOtherForm:
      openedSearchedText === null ? null : findSearchHitInOtherForm(draftHandle.draft, openedSearchedText),
    changeText: (draftTextField, text) => {
      setOpenedSearchedText(null);
      draftHandle.changeText(draftTextField, text);
    },
    chooseDiaryEntryMode,
    chooseFormOfSearchHit: (searchHit) => {
      // At once: the field has to show the other text before the word can be selected in it.
      flushSync(() => chooseDiaryEntryMode(searchHit.diaryEntryTextMode));
      if (textRef.current) selectSearchedText(textRef.current, searchHit.searchedText);
    },
  };
}
