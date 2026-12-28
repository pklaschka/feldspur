/**
 * Decides where a text is cut that does not fit on its line: in its middle, so that its head and its tail stay
 * (“PXL_20…2412.mp4”).
 * Knows nothing of the page; `MiddleTruncatedText` measures and draws.
 */

/** The widths `truncateMiddle` decides by, in CSS pixels. */
export interface TextWidths {
  availableWidthPx: number;
  ellipsisWidthPx: number;
  /** How wide the part of the text between two indices is. */
  getPartWidthPx: (startIndex: number, endIndex: number) => number;
}

/** What stands in the place of the characters left out. */
export const ELLIPSIS = "…";

/**
 * How many characters of the tail always stay, before a file extension if the text has one: “…2412” or “…2412.mp4”.
 */
const TAIL_CHARACTER_COUNT = 4;

/** A file extension at the end of a text: a dot and up to five letters or digits. */
const FILE_EXTENSION_PATTERN = /\.[A-Za-z0-9]{1,5}$/;

/** Splits a text into what is seen as one character: an umlaut of two code points (macOS file names) stays whole. */
const CHARACTER_SEGMENTER = new Intl.Segmenter(undefined, { granularity: "grapheme" });

/**
 * The text as it fits into the width: whole, or with as much of its head as there is room for, “…” and its tail. Where
 * not even one character of the head fits in front of that tail, the text is cut at its end as usual.
 */
export function truncateMiddle(text: string, textWidths: TextWidths): string {
  const { availableWidthPx, ellipsisWidthPx, getPartWidthPx } = textWidths;
  if (getPartWidthPx(0, text.length) <= availableWidthPx) return text;
  const widthBesideEllipsisPx = availableWidthPx - ellipsisWidthPx;
  const tailStartIndex = getTailStartIndex(text);
  const tailWidthPx = getPartWidthPx(tailStartIndex, text.length);
  const headEndIndex = getFittingEndIndex(text, widthBesideEllipsisPx - tailWidthPx, getPartWidthPx);
  if (headEndIndex > 0) return text.slice(0, headEndIndex) + ELLIPSIS + text.slice(tailStartIndex);
  return text.slice(0, getFittingEndIndex(text, widthBesideEllipsisPx, getPartWidthPx)) + ELLIPSIS;
}

/** Where the tail begins, which always stays: `TAIL_CHARACTER_COUNT` characters before the file extension. */
function getTailStartIndex(text: string): number {
  const fileExtensionLength = FILE_EXTENSION_PATTERN.exec(text)?.[0].length ?? 0;
  const characterStartIndices = getCharacterStartIndices(text.slice(0, text.length - fileExtensionLength));
  return characterStartIndices.at(-TAIL_CHARACTER_COUNT) ?? 0;
}

/** Up to where the head of the text fits into the width, by whole characters; 0 where not even the first one does. */
function getFittingEndIndex(text: string, widthPx: number, getPartWidthPx: TextWidths["getPartWidthPx"]): number {
  return getCharacterStartIndices(text).findLast((endIndex) => getPartWidthPx(0, endIndex) <= widthPx) ?? 0;
}

/** The index at which each character of the text begins. */
function getCharacterStartIndices(text: string): number[] {
  return Array.from(CHARACTER_SEGMENTER.segment(text), (character) => character.index);
}
