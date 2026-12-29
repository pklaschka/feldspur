/**
 * A search hit in the form of a diary entry that is not chosen: “Kurzform” and “Volltext” are two texts, the search
 * finds words in both, and the sheet shows one of them or, with “Nur Scan”, none. Pure calculation, tested in
 * `apps/desktop/test/room-transcription-diary-search-hit.test.ts`.
 */
import type { DiaryEntryMode } from "../../../../shared/api.ts";
import {
  countSearchedWordsSideBySide,
  findBestSearchedPlace,
  shortenTextBefore,
  type SearchedPlace,
} from "../../../platform/index.ts";
import { getTableKeys } from "../tableKeys.ts";
import { TEXT_FIELD_BY_DIARY_ENTRY_MODE, type DiaryEntryDraft } from "./diaryEntryDraft.ts";

/** The forms that have a text. */
export type DiaryEntryTextMode = Exclude<DiaryEntryMode, "scan">;

/** Where the words of a search hit stand that the sheet does not show. */
export interface SearchHitInOtherForm {
  /** The form whose text holds them. */
  diaryEntryTextMode: DiaryEntryTextMode;
  /** The searched words to mark there: all of them, or those that only this text has. */
  searchQuery: string;
  /**
   * The text around the place where the most of them stand side by side, cut at whole words, with “…” where it was cut.
   */
  excerpt: string;
}

/** The text of a form not chosen, with the best place of the searched words in it. */
interface FoundFormText {
  diaryEntryTextMode: DiaryEntryTextMode;
  text: string;
  searchedPlace: SearchedPlace;
}

/** How many characters of the text the excerpt keeps on each side of the words found, before it is cut at a space. */
const EXCERPT_SIDE_CHARACTER_COUNT = 40;

/**
 * Finds the text of a form that is not chosen where it shows the hit better than the sheet does: more of the searched
 * words stand side by side there, or it holds words that title and text shown lack.
 *
 * @param draft The texts as they stand in the sheet, with the form chosen.
 * @param searchQuery What was typed into the search.
 * @returns `null` when the sheet shows the hit as well as any other form would.
 */
export function findSearchHitInOtherForm(draft: DiaryEntryDraft, searchQuery: string): SearchHitInOtherForm | null {
  const shownTextField = TEXT_FIELD_BY_DIARY_ENTRY_MODE[draft.diaryEntryMode];
  const shownTexts = [draft.title, shownTextField === null ? "" : draft[shownTextField]];
  const shownWordCount = Math.max(...shownTexts.map((text) => countSearchedWordsSideBySide(text, searchQuery)));
  const bestFormText = findBestTextOfOtherForms(draft, searchQuery);
  if (bestFormText && bestFormText.searchedPlace.searchedWordCount > shownWordCount)
    return toSearchHitInOtherForm(bestFormText, searchQuery);
  const missingWords = searchQuery
    .split(/\s+/)
    .filter((word) => shownTexts.every((shownText) => countSearchedWordsSideBySide(shownText, word) === 0))
    .join(" ");
  const formTextOfMissingWords = findBestTextOfOtherForms(draft, missingWords);
  return formTextOfMissingWords && toSearchHitInOtherForm(formTextOfMissingWords, missingWords);
}

/**
 * The best place of the searched words among the texts of the forms not chosen; between equals “Kurzform” goes first.
 */
function findBestTextOfOtherForms(draft: DiaryEntryDraft, searchQuery: string): FoundFormText | null {
  let bestFormText: FoundFormText | null = null;
  for (const diaryEntryMode of getTableKeys(TEXT_FIELD_BY_DIARY_ENTRY_MODE)) {
    if (diaryEntryMode === "scan" || diaryEntryMode === draft.diaryEntryMode) continue;
    const text = draft[TEXT_FIELD_BY_DIARY_ENTRY_MODE[diaryEntryMode]];
    const searchedPlace = findBestSearchedPlace(text, searchQuery);
    if (searchedPlace && searchedPlace.searchedWordCount > (bestFormText?.searchedPlace.searchedWordCount ?? 0))
      bestFormText = { diaryEntryTextMode: diaryEntryMode, text, searchedPlace };
  }
  return bestFormText;
}

/** What the note shows of a text found. */
function toSearchHitInOtherForm(formText: FoundFormText, searchQuery: string): SearchHitInOtherForm {
  const { diaryEntryTextMode, text, searchedPlace } = formText;
  return { diaryEntryTextMode, searchQuery, excerpt: getExcerpt(text, searchedPlace) };
}

/** The text around a place, cut at spaces and in one line. */
function getExcerpt(text: string, { startIndex, endIndex }: SearchedPlace): string {
  const textAfter = text.slice(endIndex);
  const excerptBefore = shortenTextBefore(text.slice(0, startIndex), EXCERPT_SIDE_CHARACTER_COUNT);
  const excerptAfter =
    textAfter.length > EXCERPT_SIDE_CHARACTER_COUNT
      ? `${textAfter.slice(0, EXCERPT_SIDE_CHARACTER_COUNT).replace(/\s+\S*$/, "")} …`
      : textAfter;
  return `${excerptBefore}${text.slice(startIndex, endIndex)}${excerptAfter}`.replace(/\s+/g, " ").trim();
}
