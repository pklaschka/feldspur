/**
 * Comparing texts as a search does it: without accents and case, word by word, and the pieces of a text a query marks.
 * The search in the header (`shell`) and the search inside a room use the same, so both find the same.
 */

/** A word of a query found in a text: which one, and where. */
export interface SearchedWordHit {
  /** The word in the form for comparing. */
  searchedWord: string;
  /** Where it stands in the text as it is, `endIndex` behind its last character. */
  startIndex: number;
  endIndex: number;
}

/** Up to this character code a letter has neither an accent nor a second form but its lower case. */
const LAST_ASCII_CODE = 0x7f;

/** Splits a text into pieces, those that match the query marked (for display). */
export function getHighlightedParts(text: string, query: string): { text: string; hit: boolean }[] {
  const searchedWordHits = findSearchedWordHits(text, query);
  if (!searchedWordHits.length) return [{ text, hit: false }];
  const isMarkedAt = Array.from({ length: text.length }, () => false);
  for (const { startIndex, endIndex } of searchedWordHits) isMarkedAt.fill(true, startIndex, endIndex);
  const highlightedParts: { text: string; hit: boolean }[] = [];
  for (let charIndex = 0; charIndex < text.length; charIndex++) {
    const lastPart = highlightedParts.at(-1);
    if (lastPart && lastPart.hit === isMarkedAt[charIndex]) lastPart.text += text[charIndex];
    else highlightedParts.push({ text: text[charIndex]!, hit: isMarkedAt[charIndex]! });
  }
  return highlightedParts;
}

/** Every place where a word of a query stands in a text, word by word; they can overlap. */
export function findSearchedWordHits(text: string, query: string): SearchedWordHit[] {
  const searchedWords = new Set(splitNormalizedWords(query));
  if (searchedWords.size === 0) return [];
  const { normalizedText, startIndices, endIndices } = normalizeWithIndices(text);
  const searchedWordHits: SearchedWordHit[] = [];
  for (const searchedWord of searchedWords) {
    for (
      let hitIndex = normalizedText.indexOf(searchedWord);
      hitIndex >= 0;
      hitIndex = normalizedText.indexOf(searchedWord, hitIndex + 1)
    )
      searchedWordHits.push({
        searchedWord,
        startIndex: startIndices[hitIndex]!,
        endIndex: endIndices[hitIndex + searchedWord.length - 1]!,
      });
  }
  return searchedWordHits;
}

/** Form for comparing: without accents, lower case, ß as ss. */
export function normalizeForComparing(text: string) {
  return text.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().replace(/ß/g, "ss");
}
/** The words of a query in the form for comparing; empty when it has none. */
export function splitNormalizedWords(query: string) {
  return normalizeForComparing(query).split(/\s+/).filter(Boolean);
}

/**
 * The form for comparing together with where each of its characters comes from: it can be longer than the text (ß as ss)
 * or shorter (an accent typed as a character of its own).
 *
 * @returns Per character of `normalizedText` the index in the text it starts at and the one behind it; an accent of its
 *   own belongs to the letter before it.
 */
function normalizeWithIndices(text: string): {
  normalizedText: string;
  startIndices: number[];
  endIndices: number[];
} {
  let normalizedText = "";
  const startIndices: number[] = [];
  const endIndices: number[] = [];
  for (let charIndex = 0; charIndex < text.length; charIndex++) {
    const character = text[charIndex]!;
    // Most letters are plain ones; to normalize each would take ten times as long, and the search asks this of every hit.
    const normalizedCharacter =
      text.charCodeAt(charIndex) <= LAST_ASCII_CODE ? character.toLowerCase() : normalizeForComparing(character);
    if (normalizedCharacter === "" && endIndices.length > 0) endIndices[endIndices.length - 1] = charIndex + 1;
    for (let partIndex = 0; partIndex < normalizedCharacter.length; partIndex++) {
      startIndices.push(charIndex);
      endIndices.push(charIndex + 1);
    }
    normalizedText += normalizedCharacter;
  }
  return { normalizedText, startIndices, endIndices };
}
