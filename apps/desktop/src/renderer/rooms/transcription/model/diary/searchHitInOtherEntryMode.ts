/**
 * A search hit in an entry mode that is not chosen for the diary entry: “Kurzform” and “Volltext” are two texts, the
 * search finds words in both, and the sheet shows one of them or, with “Nur Scan”, none. Pure calculation, tested in
 * `apps/desktop/test/renderer/rooms/transcription/diary/room-transcription-diary-search-hit.test.ts`.
 */
import type { DiaryEntryMode } from "../../../../../shared/api/index.ts";
import {
  countSearchedWordsSideBySide,
  findBestSearchedPlace,
  getTableKeys,
  type SearchedPlace,
  shortenTextBefore,
} from "../../../../model/index.ts";
import { type DiaryEntryDraft, TEXT_FIELD_BY_DIARY_ENTRY_MODE } from "./diaryEntryDraft.ts";

/** The entry modes that have a text. */
export type DiaryEntryTextMode = Exclude<DiaryEntryMode, "scan">;

/** Where the words of a search hit are when the sheet does not show them. */
export interface SearchHitInOtherEntryMode {
  /** The entry mode whose text holds them. */
  diaryEntryTextMode: DiaryEntryTextMode;
  /** The searched words to mark there: all of them, or those that only this text has. */
  searchQuery: string;
  /**
   * The text around the place where most of them are side by side, cut at whole words, with “…” where it was cut.
   */
  excerpt: string;
}

/** The text of an entry mode not chosen, with the best place of the searched words in it. */
interface FoundText {
  diaryEntryTextMode: DiaryEntryTextMode;
  text: string;
  searchedPlace: SearchedPlace;
}

/** How many characters of the text the excerpt keeps on each side of the words found, before it is cut at a space. */
const EXCERPT_SIDE_CHARACTER_COUNT = 40;

/**
 * Finds the text of an entry mode that is not chosen where it shows the hit better than the sheet does: more of the
 * searched words are side by side there, or it holds words that are missing from the title and text shown.
 *
 * @param draft The texts as they are in the sheet, with the entry mode chosen.
 * @param searchQuery What was typed into the search.
 * @returns `null` when the sheet shows the hit as well as any other entry mode would.
 */
export function findSearchHitInOtherEntryMode(
  draft: DiaryEntryDraft,
  searchQuery: string,
): SearchHitInOtherEntryMode | null {
  const shownTextField = TEXT_FIELD_BY_DIARY_ENTRY_MODE[draft.diaryEntryMode];
  const shownTexts = [draft.title, shownTextField === null ? "" : draft[shownTextField]];
  const shownWordCount = Math.max(...shownTexts.map((text) => countSearchedWordsSideBySide(text, searchQuery)));
  const bestFoundText = findBestTextOfOtherEntryModes(draft, searchQuery);
  if (bestFoundText && bestFoundText.searchedPlace.searchedWordCount > shownWordCount)
    return toSearchHitInOtherEntryMode(bestFoundText, searchQuery);
  const missingWords = searchQuery
    .split(/\s+/)
    .filter((word) => shownTexts.every((shownText) => countSearchedWordsSideBySide(shownText, word) === 0))
    .join(" ");
  const foundTextOfMissingWords = findBestTextOfOtherEntryModes(draft, missingWords);
  return foundTextOfMissingWords && toSearchHitInOtherEntryMode(foundTextOfMissingWords, missingWords);
}

/**
 * Whether the title is the field to select the searched words in: more of them are side by side there than in the text.
 */
export function isSearchedPlaceBetterInTitle(title: string, text: string | null, searchQuery: string | null): boolean {
  if (searchQuery === null) return false;
  return countSearchedWordsSideBySide(title, searchQuery) > countSearchedWordsSideBySide(text ?? "", searchQuery);
}

/**
 * The best place of the searched words among the texts of the entry modes not chosen; between equals “Kurzform” goes
 * first.
 */
function findBestTextOfOtherEntryModes(draft: DiaryEntryDraft, searchQuery: string): FoundText | null {
  let bestFoundText: FoundText | null = null;
  for (const diaryEntryMode of getTableKeys(TEXT_FIELD_BY_DIARY_ENTRY_MODE)) {
    if (diaryEntryMode === "scan" || diaryEntryMode === draft.diaryEntryMode) continue;
    const text = draft[TEXT_FIELD_BY_DIARY_ENTRY_MODE[diaryEntryMode]];
    const searchedPlace = findBestSearchedPlace(text, searchQuery);
    if (searchedPlace && searchedPlace.searchedWordCount > (bestFoundText?.searchedPlace.searchedWordCount ?? 0))
      bestFoundText = { diaryEntryTextMode: diaryEntryMode, text, searchedPlace };
  }
  return bestFoundText;
}

/** What the note shows of a text found. */
function toSearchHitInOtherEntryMode(foundText: FoundText, searchQuery: string): SearchHitInOtherEntryMode {
  const { diaryEntryTextMode, text, searchedPlace } = foundText;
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
