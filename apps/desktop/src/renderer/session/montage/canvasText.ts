/** Text on a canvas: cut off, broken into lines, digits of one width. A canvas offers none of the three itself. */

/** The canvas the overlays are drawn on: in the page (preview) or off the screen (export). */
export type OverlayContext2D = CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D;

/** The text as far as it fits into the width, with “…” where it was cut off; measured in the font that is set. */
export function truncateText(context2D: OverlayContext2D, text: string, maxWidth: number): string {
  if (context2D.measureText(text).width <= maxWidth) return text;
  const characters = [...text];
  while (characters.length > 1 && context2D.measureText(`${characters.join("")}…`).width > maxWidth) characters.pop();
  return `${characters.join("")}…`;
}

/** The text in lines no wider than `maxWidth`, broken between words; its own line breaks stay. */
export function getTextLines(context2D: OverlayContext2D, text: string, maxWidth: number): string[] {
  return text.split("\n").flatMap((paragraph) => {
    const lines: string[] = [];
    let line = "";
    for (const word of paragraph.split(/\s+/)) {
      const longerLine = line ? `${line} ${word}` : word;
      if (line && context2D.measureText(longerLine).width > maxWidth) {
        lines.push(line);
        line = word;
      } else line = longerLine;
    }
    return [...lines, line];
  });
}

const DIGITS = [..."0123456789"];

/**
 * Writes a time so that it does not jitter as it runs: every digit takes the width of the widest one, as
 * `font-variant-numeric: tabular-nums` does in the app (a canvas does not know it).
 *
 * @returns How wide the text came out.
 */
export function fillTextWithEvenDigits(
  context2D: OverlayContext2D,
  text: string,
  startX: number,
  middleY: number,
): number {
  const digitWidth = Math.max(...DIGITS.map((digit) => context2D.measureText(digit).width));
  let characterX = startX;
  for (const character of text) {
    const characterWidth = context2D.measureText(character).width;
    const cellWidth = DIGITS.includes(character) ? digitWidth : characterWidth;
    context2D.fillText(character, characterX + (cellWidth - characterWidth) / 2, middleY);
    characterX += cellWidth;
  }
  return characterX - startX;
}
