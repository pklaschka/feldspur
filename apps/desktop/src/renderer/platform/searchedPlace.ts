/**
 * The one place of a text a search hit stands for, where only one can be shown: the selection of a field, the excerpt
 * in a note, the few lines of a hit in the list. Which characters match is up to `text.ts`, the same for the search,
 * its marks and this.
 */
import { findSearchedWordHits, splitNormalizedWords, type SearchedWordHit } from "./text.ts";

/** A stretch of a text in which searched words stand side by side. */
export interface SearchedPlace {
  startIndex: number;
  /** Behind the last character. */
  endIndex: number;
  /** How many of the words typed into the search stand there; a word typed twice counts twice. */
  searchedWordCount: number;
}

/** A place on trial, with what decides between two that hold equally many searched words. */
interface SearchedPlaceCandidate extends SearchedPlace {
  /** How many of the words counted stand at the start of a word of the text (“der”, not “wieder”). */
  wordStartCount: number;
}

/**
 * What may stand between two searched words side by side: the rest of a word that was typed in part (“Bewegung” finds
 * “Bewegungen”), blanks and punctuation, and the start of the next word.
 */
const NEIGHBOUR_GAP_PATTERN = /^[\p{L}\p{N}\p{M}]*[^\p{L}\p{N}\p{M}]*[\p{L}\p{N}\p{M}]*$/u;
/** So many characters from the start of a text are seen wherever its first two lines are shown. */
const SURELY_SEEN_CHARACTER_COUNT = 80;
/** A text that starts at a searched place keeps so many characters before it: the place stands in the first line. */
const LEAD_IN_CHARACTER_COUNT = 40;
/** A character that belongs to a word. */
const WORD_CHARACTER_PATTERN = /[\p{L}\p{N}\p{M}]/u;

/** How many searched words stand side by side at the best place of a text; 0 when it holds none. */
export function countSearchedWordsSideBySide(text: string, query: string): number {
  return findBestSearchedPlace(text, query)?.searchedWordCount ?? 0;
}

/**
 * Finds the place of a text where the most searched words stand side by side, in whatever order: for “Bewegungen der
 * Hand” the whole phrase, where they stand apart a single one of them. Between equals the one whose words start a word
 * of the text wins, then the first in the text.
 *
 * @returns `null` when the text holds none of the words.
 */
export function findBestSearchedPlace(text: string, query: string): SearchedPlace | null {
  const searchedWords = splitNormalizedWords(query);
  const searchedWordHits = getOutermostHits(findSearchedWordHits(text, query));
  let bestPlace: SearchedPlaceCandidate | null = null;
  for (let firstHitIndex = 0; firstHitIndex < searchedWordHits.length; firstHitIndex++) {
    const place = getPlaceFromHit(text, searchedWords, searchedWordHits, firstHitIndex);
    if (bestPlace === null || isBetterPlace(place, bestPlace)) bestPlace = place;
  }
  return bestPlace;
}

/**
 * A text for where only its first lines are seen, such as a hit in the list of the search: it starts a little before
 * the best searched place, at a word and with “…”, where that place lies too far on to be seen otherwise.
 *
 * @returns The whole text when the place lies near its start, or when it holds none of the words.
 */
export function getTextFromSearchedPlace(text: string, query: string): string {
  const searchedPlace = findBestSearchedPlace(text, query);
  if (!searchedPlace || searchedPlace.endIndex <= SURELY_SEEN_CHARACTER_COUNT) return text;
  const { startIndex } = searchedPlace;
  return `${shortenTextBefore(text.slice(0, startIndex), LEAD_IN_CHARACTER_COUNT)}${text.slice(startIndex)}`;
}

/** The end of a text that stands before a searched place, cut at a word, with “…” where it was cut. */
export function shortenTextBefore(textBefore: string, characterCount: number): string {
  if (textBefore.length <= characterCount) return textBefore;
  return `… ${textBefore.slice(-characterCount).replace(/^\S*\s+/, "")}`;
}

/** The place that starts with a hit and takes in the neighbours behind it that add a word typed. */
function getPlaceFromHit(
  text: string,
  searchedWords: readonly string[],
  searchedWordHits: readonly SearchedWordHit[],
  firstHitIndex: number,
): SearchedPlaceCandidate {
  const { startIndex, endIndex: firstEndIndex, searchedWord: firstWord } = searchedWordHits[firstHitIndex]!;
  const place: SearchedPlaceCandidate = {
    startIndex,
    endIndex: firstEndIndex,
    searchedWordCount: 0,
    wordStartCount: 0,
  };
  const wordsToFind = [...searchedWords];
  let neighboursEndIndex = firstEndIndex;
  for (let hitIndex = firstHitIndex; hitIndex < searchedWordHits.length; hitIndex++) {
    const hit = searchedWordHits[hitIndex]!;
    if (!NEIGHBOUR_GAP_PATTERN.test(text.slice(neighboursEndIndex, hit.startIndex))) break;
    neighboursEndIndex = Math.max(neighboursEndIndex, hit.endIndex);
    const isWordStillToFind = wordsToFind.includes(hit.searchedWord);
    // The first word once more than typed: the place that starts behind it holds as much and is shorter.
    if (!isWordStillToFind && hit.searchedWord === firstWord) break;
    if (!isWordStillToFind) continue;
    wordsToFind.splice(wordsToFind.indexOf(hit.searchedWord), 1);
    place.endIndex = neighboursEndIndex;
    place.searchedWordCount++;
    if (isAtWordStart(text, hit)) place.wordStartCount++;
  }
  return place;
}

/** Whether a place says more of what was searched than another, which stands before it in the text. */
function isBetterPlace(place: SearchedPlaceCandidate, otherPlace: SearchedPlaceCandidate): boolean {
  if (place.searchedWordCount !== otherPlace.searchedWordCount)
    return place.searchedWordCount > otherPlace.searchedWordCount;
  return place.wordStartCount > otherPlace.wordStartCount;
}

/**
 * The hits in the order of the text, without those that lie within another one (“er” in “weiter”, when both are
 * searched).
 */
function getOutermostHits(searchedWordHits: readonly SearchedWordHit[]): SearchedWordHit[] {
  let furthestEndIndex = 0;
  return searchedWordHits
    .toSorted((a, b) => a.startIndex - b.startIndex || b.endIndex - a.endIndex)
    .filter(({ endIndex }) => {
      const isOutermost = endIndex > furthestEndIndex;
      furthestEndIndex = Math.max(furthestEndIndex, endIndex);
      return isOutermost;
    });
}

/** Whether a hit stands at the start of a word of the text. */
function isAtWordStart(text: string, { startIndex }: SearchedWordHit): boolean {
  return !WORD_CHARACTER_PATTERN.test(text.charAt(startIndex - 1));
}
