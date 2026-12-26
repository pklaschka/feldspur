/** Text on a canvas: cut off, or broken into lines. A canvas offers neither itself. */

/** What the overlays are drawn with: a canvas off the screen. */
export type OverlayContext2D = OffscreenCanvasRenderingContext2D;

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
