/**
 * A search hit in the form of a diary entry that is not chosen: “Kurzform” and “Volltext” are two texts, the search
 * finds words in both, and the sheet shows one of them or, with “Nur Scan”, none. Pure calculation, tested in
 * `apps/desktop/test/room-transcription-diary-search-hit.test.ts`.
 */
import type { DiaryEntryMode } from "../../../../shared/api.ts";
import { findFirstHighlightedRange } from "../../../platform/index.ts";
import { getTableKeys } from "../tableKeys.ts";
import { TEXT_FIELD_BY_DIARY_ENTRY_MODE, type DiaryEntryDraft } from "./diaryEntryDraft.ts";

/** The forms that have a text. */
export type DiaryEntryTextMode = Exclude<DiaryEntryMode, "scan">;

/** Where the words of a search hit stand that the sheet does not show. */
export interface SearchHitInOtherForm {
  /** The form whose text holds them. */
  diaryEntryTextMode: DiaryEntryTextMode;
  /** The searched words that only this text has. */
  searchedText: string;
  /** The text around the first of them, cut at whole words, with “…” where it was cut. */
  excerpt: string;
}

/** How many characters of the text the excerpt keeps on each side of the words found, before it is cut at a space. */
const EXCERPT_SIDE_CHARACTER_COUNT = 40;

/**
 * Finds the searched words the sheet does not show, because they stand in the text of a form that is not chosen.
 *
 * @param draft The texts as they stand in the sheet, with the form chosen.
 * @param searchedText What was typed into the search.
 * @returns `null` when title and text shown hold every word, or no other text holds one of the missing ones.
 */
export function findSearchHitInOtherForm(draft: DiaryEntryDraft, searchedText: string): SearchHitInOtherForm | null {
  const shownTextField = TEXT_FIELD_BY_DIARY_ENTRY_MODE[draft.diaryEntryMode];
  const shownTexts = [draft.title, shownTextField === null ? "" : draft[shownTextField]];
  const missingWords = searchedText
    .split(/\s+/)
    .filter((word) => shownTexts.every((shownText) => findFirstHighlightedRange(shownText, word) === null))
    .join(" ");
  for (const diaryEntryMode of getTableKeys(TEXT_FIELD_BY_DIARY_ENTRY_MODE)) {
    if (diaryEntryMode === "scan" || diaryEntryMode === draft.diaryEntryMode) continue;
    const text = draft[TEXT_FIELD_BY_DIARY_ENTRY_MODE[diaryEntryMode]];
    const foundRange = findFirstHighlightedRange(text, missingWords);
    if (foundRange)
      return {
        diaryEntryTextMode: diaryEntryMode,
        searchedText: missingWords,
        excerpt: getExcerpt(text, foundRange),
      };
  }
  return null;
}

/** The text around a range, cut at spaces and in one line. */
function getExcerpt(text: string, { startIndex, endIndex }: { startIndex: number; endIndex: number }): string {
  const textBefore = text.slice(0, startIndex);
  const textAfter = text.slice(endIndex);
  const excerptBefore =
    textBefore.length > EXCERPT_SIDE_CHARACTER_COUNT
      ? `… ${textBefore.slice(-EXCERPT_SIDE_CHARACTER_COUNT).replace(/^\S*\s+/, "")}`
      : textBefore;
  const excerptAfter =
    textAfter.length > EXCERPT_SIDE_CHARACTER_COUNT
      ? `${textAfter.slice(0, EXCERPT_SIDE_CHARACTER_COUNT).replace(/\s+\S*$/, "")} …`
      : textAfter;
  return `${excerptBefore}${text.slice(startIndex, endIndex)}${excerptAfter}`.replace(/\s+/g, " ").trim();
}
