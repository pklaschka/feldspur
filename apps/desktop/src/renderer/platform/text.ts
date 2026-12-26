/**
 * Comparing texts as a search does it: without accents and case, word by word, and the pieces of a text a query marks.
 * The search in the header (`shell`) and the search inside a room use the same, so both find the same.
 */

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

/** Form for comparing: without accents, lower case, ß as ss. */
export function normalizeForComparing(text: string) {
  return text.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().replace(/ß/g, "ss");
}
/** The words of a query in the form for comparing; empty when it has none. */
export function splitNormalizedWords(query: string) {
  return normalizeForComparing(query).split(/\s+/).filter(Boolean);
}
