/**
 * Comparing texts as a search does it: without accents and case, word by word, and the pieces of a text a query marks.
 * The search in the header (`shell`) and the search inside a room use the same, so both find the same.
 */

/** Where in a text the first word of the query stands, for a field that can only select it; `null` if none does. */
export function findFirstHighlightedRange(
  text: string,
  query: string,
): { startIndex: number; endIndex: number } | null {
  let startIndex = 0;
  for (const textPart of getHighlightedParts(text, query)) {
    if (textPart.hit) return { startIndex, endIndex: startIndex + textPart.text.length };
    startIndex += textPart.text.length;
  }
  return null;
}

/** Splits a text into pieces, those that match the query marked (for display). */
export function getHighlightedParts(text: string, query: string): { text: string; hit: boolean }[] {
  const queryTerms = splitNormalizedWords(query);
  if (!queryTerms.length) return [{ text, hit: false }];
  const { normalizedText, textIndices } = normalizeWithIndices(text);
  const isMarkedAt = Array.from({ length: text.length }, () => false);
  for (const term of queryTerms) {
    for (
      let hitIndex = normalizedText.indexOf(term);
      hitIndex >= 0;
      hitIndex = normalizedText.indexOf(term, hitIndex + 1)
    )
      isMarkedAt.fill(true, textIndices[hitIndex], textIndices[hitIndex + term.length - 1]! + 1);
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

/**
 * The form for comparing together with where each of its characters comes from: it can be longer than the text (ß as ss)
 * or shorter (an accent typed as a character of its own).
 */
function normalizeWithIndices(text: string): { normalizedText: string; textIndices: number[] } {
  const normalizedCharacters = Array.from({ length: text.length }, (_, charIndex) =>
    normalizeForComparing(text[charIndex]!),
  );
  return {
    normalizedText: normalizedCharacters.join(""),
    textIndices: normalizedCharacters.flatMap((normalizedCharacter, charIndex) =>
      Array.from(normalizedCharacter, () => charIndex),
    ),
  };
}
