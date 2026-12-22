/**
 * The overlays of the montage, only for matching: at the top the time of day, the episode, the session and the montage
 * ID; in each video cell the short label, file and position in the original; at the bottom the running audio sources.
 * Drawn on a canvas in the UI, because the LGPL build of FFmpeg cannot set text. The main area stays transparent, the
 * videos lie beneath it.
 *
 * Areas and cells come from `packages/media/src/layout.ts` (`getMontageLayout`, `getVideoTiles`), so the preview and
 * the montage video share one grid. The words are German in every language of the UI: they are part of the montage,
 * whose other texts (episode, card) also come in German from the main process.
 */
import { SECOND_DURATION_MS, toPlainTimeString } from "@feldspur/core/time";
import type { OverlayFrame, OverlayHeader, OverlayMedia } from "@feldspur/media";
import { getVideoTiles, type Box, type MontageLayout } from "@feldspur/media/layout";
import { formatGermanDate, formatHms } from "@feldspur/media/methods-table";
import { fillTextWithEvenDigits, getTextLines, truncateText, type OverlayContext2D } from "./canvasText.ts";
import { getOverlayStyle, type OverlayStyle } from "./overlayStyle.ts";

/** What every part of the overlay is drawn with. */
interface OverlayPen {
  context2D: OverlayContext2D;
  montageLayout: MontageLayout;
  overlayStyle: OverlayStyle;
  /** A length in the frame of 1280 × 720, in which the measures here are written, in pixels of this format. */
  toPx: (length: number) => number;
  /** Sets the size of the text (as for `toPx`) and its weight. */
  setFont: (size: number, weight?: number) => void;
}

/** Distance of the text in the bars from the edge of the frame. */
const BAR_PADDING = 16;
/** A card shows at most this many lines of text, fewer where the main area is lower. */
const MAX_CARD_LINES = 6;
const CARD_LINE_HEIGHT = 30;
const STRONG_WEIGHT = 600;

function createOverlayPen(context2D: OverlayContext2D, montageLayout: MontageLayout): OverlayPen {
  const overlayStyle = getOverlayStyle();
  const toPx = (length: number) => length * montageLayout.unit;
  const setFont = (size: number, weight = 400) => {
    context2D.font = `${weight} ${toPx(size)}px ${overlayStyle.fontFamily}`;
  };
  return { context2D, montageLayout, overlayStyle, toPx, setFont };
}

/** A position in a file as h:mm:ss: only seconds that have passed count, as on a running clock. */
const formatMediaPosition = (atMediaMs: number) =>
  formatHms(Math.floor(atMediaMs / SECOND_DURATION_MS) * SECOND_DURATION_MS);

/** “V-01 Kamera Stativ · C0001.MP4 · 0:12:34” */
const formatOverlayMedia = (overlayMedia: OverlayMedia) =>
  `${overlayMedia.label} · ${overlayMedia.fileName} · ${formatMediaPosition(overlayMedia.atMediaMs)}`;

function getMontageIdBoxOf({ context2D, montageLayout, toPx, setFont }: OverlayPen, montageId: string): Box {
  setFont(14, STRONG_WEIGHT);
  const width = context2D.measureText(montageId).width;
  const { top } = montageLayout;
  return { x: top.x + top.width - toPx(BAR_PADDING) - width, y: top.y, width, height: top.height };
}

/** Time and episode at the left, session and montage ID at the right. The ID is always whole; the rest is cut off. */
function drawTopBar(pen: OverlayPen, overlayHeader: OverlayHeader, overlayFrame: OverlayFrame): void {
  const { context2D, montageLayout, overlayStyle, toPx, setFont } = pen;
  const { top } = montageLayout;
  const middleY = top.y + top.height / 2;
  context2D.fillStyle = overlayStyle.barColor;
  context2D.fillRect(top.x, top.y, top.width, top.height);

  const { montageId } = overlayHeader;
  const montageIdBox = getMontageIdBoxOf(pen, montageId);
  context2D.fillStyle = overlayStyle.inkColor;
  context2D.fillText(montageId, montageIdBox.x, middleY);

  // A card stands for a whole gap: only about when it begins.
  const plainTimeText =
    overlayFrame.kind === "card"
      ? `≈ ${toPlainTimeString(overlayFrame.plainDateTimeMs, { smallestUnit: "minute" })}`
      : toPlainTimeString(overlayFrame.plainDateTimeMs);
  setFont(28, STRONG_WEIGHT);
  const plainTimeX = top.x + toPx(BAR_PADDING);
  const titleX = plainTimeX + fillTextWithEvenDigits(context2D, plainTimeText, plainTimeX, middleY) + toPx(18);

  setFont(15, STRONG_WEIGHT);
  const title = truncateText(context2D, overlayFrame.title, montageIdBox.x - toPx(14) - titleX);
  context2D.fillStyle = overlayFrame.kind === "episode" ? overlayStyle.episodeColor : overlayStyle.mutedColor;
  context2D.fillText(title, titleX, middleY);
  const titleEndX = titleX + context2D.measureText(title).width;

  setFont(14);
  const sessionEndX = montageIdBox.x - toPx(14);
  const sessionRoomWidth = sessionEndX - titleEndX - toPx(14);
  // Less than a word fits: an “…” alone would say nothing.
  if (sessionRoomWidth < toPx(60)) return;
  const sessionText = truncateText(
    context2D,
    `${overlayHeader.title} · ${formatGermanDate(overlayHeader.date)} · ${overlayHeader.modeLabel}`,
    sessionRoomWidth,
  );
  context2D.fillStyle = overlayStyle.mutedColor;
  context2D.fillText(sessionText, sessionEndX - context2D.measureText(sessionText).width, middleY);
}

/** Where each running video comes from, at the bottom left of its cell. */
function drawTileLabels(pen: OverlayPen, tiles: readonly OverlayMedia[]): void {
  const { context2D, montageLayout, overlayStyle, toPx, setFont } = pen;
  setFont(14, STRONG_WEIGHT);
  for (const [tileIndex, tileBox] of getVideoTiles(tiles.length, montageLayout).entries()) {
    const overlayMedia = tiles[tileIndex];
    if (!overlayMedia) continue;
    const label = truncateText(context2D, formatOverlayMedia(overlayMedia), tileBox.width - toPx(28));
    const tileBottomY = tileBox.y + tileBox.height;
    context2D.fillStyle = overlayStyle.barColor;
    context2D.fillRect(
      tileBox.x + toPx(6),
      tileBottomY - toPx(34),
      context2D.measureText(label).width + toPx(16),
      toPx(26),
    );
    context2D.fillStyle = overlayStyle.inkColor;
    context2D.fillText(label, tileBox.x + toPx(14), tileBottomY - toPx(21));
  }
}

/** What stands in the main area while no video runs: the text of the card, or that there is only sound or nothing. */
function drawMessageWithoutVideo(pen: OverlayPen, overlayFrame: OverlayFrame): void {
  const { context2D, montageLayout, overlayStyle, toPx, setFont } = pen;
  const { main } = montageLayout;
  const centerX = main.x + main.width / 2;
  const centerY = main.y + main.height / 2;
  context2D.textAlign = "center";
  if (overlayFrame.kind === "card") {
    setFont(30, 700);
    context2D.fillStyle = overlayStyle.inkColor;
    context2D.fillText(overlayFrame.title, centerX, centerY - toPx(50));
    setFont(20);
    context2D.fillStyle = overlayStyle.mutedColor;
    const roomHeight = main.y + main.height - centerY - toPx(16);
    const lineCount = Math.max(1, Math.min(MAX_CARD_LINES, Math.floor(roomHeight / toPx(CARD_LINE_HEIGHT)) + 1));
    const lines = getTextLines(context2D, overlayFrame.body, main.width - toPx(240)).slice(0, lineCount);
    for (const [lineIndex, line] of lines.entries())
      context2D.fillText(line, centerX, centerY + lineIndex * toPx(CARD_LINE_HEIGHT));
  } else {
    setFont(22, 500);
    context2D.fillStyle = overlayStyle.mutedColor;
    context2D.fillText(overlayFrame.sounds.length > 0 ? "Nur Ton" : "Keine Aufnahme", centerX, centerY);
  }
  context2D.textAlign = "left";
}

/** The running audio sources without a picture of their own, or where the sound comes from otherwise. */
function drawBottomBar(pen: OverlayPen, overlayFrame: OverlayFrame): void {
  const { context2D, montageLayout, overlayStyle, toPx, setFont } = pen;
  const { bottom } = montageLayout;
  const textX = bottom.x + toPx(BAR_PADDING);
  const middleY = bottom.y + bottom.height / 2;
  context2D.fillStyle = overlayStyle.barColor;
  context2D.fillRect(bottom.x, bottom.y, bottom.width, bottom.height);
  context2D.fillStyle = overlayStyle.lineColor;
  context2D.fillRect(bottom.x, bottom.y, bottom.width, Math.max(1, Math.round(toPx(1))));
  setFont(13);
  if (overlayFrame.sounds.length === 0) {
    context2D.fillStyle = overlayStyle.mutedColor;
    context2D.fillText(overlayFrame.tiles.length > 0 ? "Ton aus den Videos" : "Kein Ton", textX, middleY);
    return;
  }
  context2D.fillStyle = overlayStyle.audioColor;
  context2D.fillText("Ton", textX, middleY);
  const soundsX = bottom.x + toPx(52);
  const soundsText = overlayFrame.sounds.map(formatOverlayMedia).join("   ·   ");
  context2D.fillStyle = overlayStyle.inkColor;
  context2D.fillText(
    truncateText(context2D, soundsText, bottom.x + bottom.width - toPx(BAR_PADDING) - soundsX),
    soundsX,
    middleY,
  );
}

/**
 * Draws the overlay for one moment of the montage onto a canvas the size of the montage frame
 * (`montageLayout.width` × `montageLayout.height`) and clears what was there before. Text, bars and spacing grow with
 * `montageLayout.unit`. The page must have loaded `styles/tokens.css` and the app's typeface; a canvas does not wait
 * for a font, so draw again (or first await `document.fonts.load`) when the first picture has to be right.
 *
 * @param overlayHeader What stays the same for the whole montage (`MontagePreview.header`).
 * @param overlayFrame The moment (`getOverlayFrameAt`).
 */
export function drawMontageOverlay(
  context2D: OverlayContext2D,
  overlayHeader: OverlayHeader,
  overlayFrame: OverlayFrame,
  montageLayout: MontageLayout,
): void {
  const pen = createOverlayPen(context2D, montageLayout);
  context2D.clearRect(0, 0, montageLayout.width, montageLayout.height);
  context2D.textBaseline = "middle";
  drawTopBar(pen, overlayHeader, overlayFrame);
  if (overlayFrame.tiles.length > 0) drawTileLabels(pen, overlayFrame.tiles);
  else drawMessageWithoutVideo(pen, overlayFrame);
  drawBottomBar(pen, overlayFrame);
}

/**
 * Where `drawMontageOverlay` writes the montage ID, in pixels of the montage frame: from the top to the bottom of the
 * bar, as wide as the text. For the invisible area over it that explains the ID (`title`).
 */
export const getMontageIdBox = (context2D: OverlayContext2D, montageId: string, montageLayout: MontageLayout): Box =>
  getMontageIdBoxOf(createOverlayPen(context2D, montageLayout), montageId);

/**
 * Writes a notice into the middle of video cells that show no picture, over what `drawMontageOverlay` drew: in the
 * app's preview an original can be gone from its place or fail to play (“Original fehlt: C0002.MP4”). The montage
 * video has no such thing; there a missing original stops the export.
 *
 * @param noticeByTile The text for each video cell in the order of `overlayFrame.tiles`; `null`: none for this cell.
 */
export function drawMontageTileNotices(
  context2D: OverlayContext2D,
  noticeByTile: readonly (string | null)[],
  montageLayout: MontageLayout,
): void {
  const { overlayStyle, toPx, setFont } = createOverlayPen(context2D, montageLayout);
  setFont(22, 500);
  context2D.textBaseline = "middle";
  context2D.textAlign = "center";
  context2D.fillStyle = overlayStyle.mutedColor;
  for (const [tileIndex, tileBox] of getVideoTiles(noticeByTile.length, montageLayout).entries()) {
    const notice = noticeByTile[tileIndex];
    if (!notice) continue;
    const text = truncateText(context2D, notice, tileBox.width - toPx(2 * BAR_PADDING));
    context2D.fillText(text, tileBox.x + tileBox.width / 2, tileBox.y + tileBox.height / 2);
  }
  context2D.textAlign = "left";
}
