/**
 * What a query of the search is, without the entries it is compared with: its words in the form for comparing
 * (without accents, lower case), a time of day as people type it, and the pieces of a text a query marks. The entries
 * and the matching itself are in `search.ts`.
 */

/** Form for comparing: without accents, lower case, ß as ss. */
export const normalizeForComparing = (text: string) =>
  text.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().replace(/ß/g, "ss");
/** The words of a query in the form for comparing; empty when it has none. */
export const splitNormalizedWords = (query: string) => normalizeForComparing(query).split(/\s+/).filter(Boolean);

/** A time of day as people type it: hours with one or two digits, minutes, optionally seconds. */
const PLAIN_TIME_STRING_PATTERN = /^(\d{1,2}):(\d{2})(?::(\d{2}))?$/;

/** The time of day a word names, as the first and last “hh:mm:ss” it covers; `null` if the word is no time. */
export function parsePlainTimeStringRange(
  term: string,
): { startPlainTimeString: string; endPlainTimeString: string } | null {
  const plainTimeMatch = PLAIN_TIME_STRING_PATTERN.exec(term);
  if (!plainTimeMatch) return null;
  const [, hours, minutes, seconds] = plainTimeMatch;
  const minuteText = `${hours!.padStart(2, "0")}:${minutes}`;
  return seconds
    ? { startPlainTimeString: `${minuteText}:${seconds}`, endPlainTimeString: `${minuteText}:${seconds}` }
    : { startPlainTimeString: `${minuteText}:00`, endPlainTimeString: `${minuteText}:59` };
}

/** Splits a text into pieces, those that match the query marked (for display). */
export function getHighlightedParts(text: string, query: string): { text: string; hit: boolean }[] {
  const queryTerms = splitNormalizedWords(query);
  if (!queryTerms.length) return [{ text, hit: false }];
  const normalizedText = normalizeForComparing(text);
  // Normalizing can change the length (ß becomes ss); then the positions no longer fit and nothing is marked.
  if (normalizedText.length !== text.length) return [{ text, hit: false }];
  const isMarkedAt = Array.from({ length: text.length }, () => false);
  for (const term of queryTerms) {
    for (
      let hitIndex = normalizedText.indexOf(term);
      hitIndex >= 0;
      hitIndex = normalizedText.indexOf(term, hitIndex + 1)
    )
      isMarkedAt.fill(true, hitIndex, hitIndex + term.length);
  }
  const highlightedParts: { text: string; hit: boolean }[] = [];
  for (let charIndex = 0; charIndex < text.length; charIndex++) {
    const lastPart = highlightedParts.at(-1);
    if (lastPart && lastPart.hit === isMarkedAt[charIndex]) lastPart.text += text[charIndex];
    else highlightedParts.push({ text: text[charIndex]!, hit: isMarkedAt[charIndex]! });
  }
  return highlightedParts;
}

/** Whether the query is a time of day (“10:15”, “9:05:30”); then “nothing found” is worded for a time. */
export function isPlainTimeStringQuery(query: string): boolean {
  return PLAIN_TIME_STRING_PATTERN.test(query.trim());
}
