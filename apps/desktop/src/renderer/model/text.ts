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

/**
 * What does not count in comparing, wherever it stands: quotation marks and apostrophes, which people type as " and '
 * where the text has „ “ ” « » ‚ ‘ ’, and the soft hyphen, which nobody sees.
 */
const IGNORED_CHARACTERS_PATTERN = /["'`´„“”‟«»‚‘’‛‹›\u00AD]/gu;
/**
 * Dashes of any length, compared as a hyphen: `\p{Pd}` is Unicode's category “punctuation, dash” (hyphens, en dash, em
 * dash); the minus sign − is a math symbol and not in it.
 */
const DASH_PATTERN = /\p{Pd}/gu;
/** Punctuation around a word of a query: it belongs to the sentence the word was typed or copied from. */
const PUNCTUATION_AROUND_WORD_PATTERN = /^[([{.,;:!?…¿¡-]+|[)\]}.,;:!?…-]+$/gu;

/** Up to this character code a letter has neither an accent nor a second form but its lower case. */
const LAST_ASCII_CODE = 0x7f;

/** The characters up to there that do not count in comparing. */
const ASCII_QUOTATION_MARKS = "\"'`";
/** An accent typed as a character of its own. */
const ACCENT_PATTERN = /\p{M}/u;

/** The beginning of a text: all of it up to so many characters, a longer one cut there and ending in “…”. */
export function shortenText(text: string, maxCharacterCount: number): string {
  return text.length > maxCharacterCount ? `${text.slice(0, maxCharacterCount).trimEnd()}…` : text;
}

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

/** Form for comparing: without accents, quotation marks and apostrophes, lower case, ß as ss, every dash a hyphen. */
export function normalizeForComparing(text: string) {
  return text
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .replace(IGNORED_CHARACTERS_PATTERN, "")
    .replace(DASH_PATTERN, "-")
    .toLowerCase()
    .replace(/ß/g, "ss");
}

/**
 * The words of a query in the form for comparing, without the punctuation around them; empty when it has none. A query
 * of nothing but punctuation is looked for as it is.
 */
export function splitNormalizedWords(query: string) {
  const typedWords = normalizeForComparing(query).split(/\s+/).filter(Boolean);
  const words = typedWords.map((word) => word.replace(PUNCTUATION_AROUND_WORD_PATTERN, "")).filter(Boolean);
  return words.length > 0 ? words : typedWords;
}

/**
 * The form for comparing together with where each of its characters comes from: it can be longer than the text (ß as
 * ss) or shorter (an accent typed as a character of its own, a quotation mark).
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
    // Most letters are plain ones; to normalize each would take ten times as long, and the search asks this of every
    // hit.
    const isPlainLetter = text.charCodeAt(charIndex) <= LAST_ASCII_CODE && !ASCII_QUOTATION_MARKS.includes(character);
    const normalizedCharacter = isPlainLetter ? character.toLowerCase() : normalizeForComparing(character);
    if (ACCENT_PATTERN.test(character) && endIndices.length > 0) endIndices[endIndices.length - 1] = charIndex + 1;
    for (let partIndex = 0; partIndex < normalizedCharacter.length; partIndex++) {
      startIndices.push(charIndex);
      endIndices.push(charIndex + 1);
    }
    normalizedText += normalizedCharacter;
  }
  return { normalizedText, startIndices, endIndices };
}
