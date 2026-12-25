/**
 * The overlays of the montage, only for matching: at the top day and time of day, the episode, the session and the
 * montage ID; in each video cell the short label, file and position in the original; at the bottom the running audio
 * sources. Drawn on a canvas in the UI, because the LGPL build of FFmpeg cannot set text. The main area stays
 * transparent, the videos lie beneath it.
 *
 * Areas and cells come from `packages/media/src/layout.ts` (`getMontageLayout`, `getVideoTiles`), by which FFmpeg
 * places the videos too. The words are German in every language of the UI: they are part of the montage,
 * whose other texts (episode, card) also come in German from the main process.
 */
import { SECOND_DURATION_MS } from "@feldspur/core/time";
import type { OverlayFrame, OverlayHeader, OverlayMedia } from "@feldspur/media";
import { getVideoTiles, type MontageLayout } from "@feldspur/media/layout";
import { formatHms } from "@feldspur/media/methods-table";
import { getTextLines, truncateText, type OverlayContext2D } from "./canvasText.ts";
import { createMomentFormatter } from "./momentText.ts";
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
  /** Day, time of day and time zone of a moment (`createMomentFormatter`). */
  formatMoment: ReturnType<typeof createMomentFormatter>;
}

/** Distance of the text in the bars from the edge of the frame. */
const BAR_PADDING = 16;
/** A card shows at most this many lines of text, fewer where the main area is lower. */
const MAX_CARD_LINES = 6;
const CARD_LINE_HEIGHT = 30;
const STRONG_WEIGHT = 600;
/** Between the audio sources in the bar at the bottom. */
const SOUND_SEPARATOR = "   ·   ";

function createOverlayPen(context2D: OverlayContext2D, montageLayout: MontageLayout, timeZone: string): OverlayPen {
  const overlayStyle = getOverlayStyle();
  const toPx = (length: number) => length * montageLayout.unit;
  const setFont = (size: number, weight = 400) => {
    context2D.font = `${weight} ${toPx(size)}px ${overlayStyle.fontFamily}`;
  };
  return { context2D, montageLayout, overlayStyle, toPx, setFont, formatMoment: createMomentFormatter(timeZone) };
}

/** A position in a file as h:mm:ss: only seconds that have passed count, as on a running clock. */
const formatMediaPosition = (atMediaMs: number) =>
  formatHms(Math.floor(atMediaMs / SECOND_DURATION_MS) * SECOND_DURATION_MS);

/** “V-01 Kamera Stativ · C0001.MP4 · 0:12:34” */
const formatOverlayMedia = ({ label, fileName, atMediaMs }: OverlayMedia) =>
  `${label} · ${fileName} · ${formatMediaPosition(atMediaMs)}`;

/**
 * The same without the device, “V-01 · C0001.MP4 · 0:12:34”, where there is little room: short label, file and
 * position are what finds the place in the original. If that is still too long, the name of the file is cut off.
 */
function getShortOverlayMediaText(context2D: OverlayContext2D, overlayMedia: OverlayMedia, maxWidth: number): string {
  const positionText = ` · ${formatMediaPosition(overlayMedia.atMediaMs)}`;
  const shortLabel = overlayMedia.label.split(" ")[0]!;
  const roomWidth = maxWidth - context2D.measureText(positionText).width;
  return truncateText(context2D, `${shortLabel} · ${overlayMedia.fileName}`, roomWidth) + positionText;
}

/** Less room than this holds no word of the session's title: an “…” alone would say nothing. */
const MIN_SESSION_TITLE_WIDTH = 40;

/**
 * “Wochenmarkt · Echtzeit” as far as it fits. Only the title is cut off or left out: whether the montage is in real
 * time or cut by episodes decides what a position in the video means.
 */
function getSessionText({ context2D, toPx }: OverlayPen, overlayHeader: OverlayHeader, maxWidth: number): string {
  const { title, montageModeLabel } = overlayHeader;
  const titleRoomWidth = maxWidth - context2D.measureText(` · ${montageModeLabel}`).width;
  if (context2D.measureText(title).width > titleRoomWidth && titleRoomWidth < toPx(MIN_SESSION_TITLE_WIDTH))
    return montageModeLabel;
  return `${truncateText(context2D, title, titleRoomWidth)} · ${montageModeLabel}`;
}

/**
 * Time and episode at the left, session, kind of montage and montage ID at the right. The kind of montage and the ID
 * are always whole; the rest is cut off.
 */
function drawTopBar(pen: OverlayPen, overlayHeader: OverlayHeader, overlayFrame: OverlayFrame): void {
  const { context2D, montageLayout, overlayStyle, toPx, setFont, formatMoment } = pen;
  const { top } = montageLayout;
  const middleY = top.y + top.height / 2;
  context2D.fillStyle = overlayStyle.barColor;
  context2D.fillRect(top.x, top.y, top.width, top.height);

  setFont(14, STRONG_WEIGHT);
  const { montageId } = overlayHeader;
  const montageIdX = top.x + top.width - toPx(BAR_PADDING) - context2D.measureText(montageId).width;
  context2D.fillStyle = overlayStyle.inkColor;
  context2D.fillText(montageId, montageIdX, middleY);

  setFont(28, STRONG_WEIGHT);
  const momentX = top.x + toPx(BAR_PADDING);
  const momentText = formatMoment(overlayFrame);
  context2D.fillText(momentText, momentX, middleY);
  const titleX = momentX + context2D.measureText(momentText).width + toPx(18);

  setFont(14);
  const sessionEndX = montageIdX - toPx(14);
  const montageModeWidth = context2D.measureText(overlayHeader.montageModeLabel).width;
  setFont(15, STRONG_WEIGHT);
  const title = truncateText(context2D, overlayFrame.title, sessionEndX - montageModeWidth - toPx(14) - titleX);
  context2D.fillStyle = overlayFrame.kind === "episode" ? overlayStyle.episodeColor : overlayStyle.mutedColor;
  context2D.fillText(title, titleX, middleY);
  const titleEndX = titleX + context2D.measureText(title).width;

  setFont(14);
  const sessionText = getSessionText(pen, overlayHeader, sessionEndX - titleEndX - toPx(14));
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
    const maxLabelWidth = tileBox.width - toPx(28);
    const wholeLabel = formatOverlayMedia(overlayMedia);
    const label =
      context2D.measureText(wholeLabel).width <= maxLabelWidth
        ? wholeLabel
        : getShortOverlayMediaText(context2D, overlayMedia, maxLabelWidth);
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

/**
 * The audio sources in one line no wider than `maxWidth`: whole if they fit, otherwise without the devices. If that is
 * still too long, the names of the files are cut off, so that short label and position of every source stay: each
 * source gets the same share of the line, and what a short one leaves goes to the longer ones.
 */
function getSoundsText(context2D: OverlayContext2D, sounds: readonly OverlayMedia[], maxWidth: number): string {
  const getWidth = (text: string) => context2D.measureText(text).width;
  const wholeText = sounds.map(formatOverlayMedia).join(SOUND_SEPARATOR);
  if (getWidth(wholeText) <= maxWidth) return wholeText;
  const soundTexts = sounds.map((overlayMedia) => getShortOverlayMediaText(context2D, overlayMedia, maxWidth));
  if (getWidth(soundTexts.join(SOUND_SEPARATOR)) > maxWidth) {
    let roomWidth = maxWidth - (sounds.length - 1) * getWidth(SOUND_SEPARATOR);
    const soundIndexesByWidth = soundTexts
      .map((soundText, soundIndex) => ({ soundIndex, width: getWidth(soundText) }))
      .toSorted((a, b) => a.width - b.width);
    for (const [doneCount, { soundIndex, width }] of soundIndexesByWidth.entries()) {
      // Whole pixels, so that sums of rounded widths do not push the line over its edge.
      const shareWidth = Math.floor(roomWidth / (sounds.length - doneCount));
      if (width > shareWidth)
        soundTexts[soundIndex] = getShortOverlayMediaText(context2D, sounds[soundIndex]!, shareWidth);
      roomWidth -= getWidth(soundTexts[soundIndex]!);
    }
  }
  // Only with so many sources that not even their short labels and positions fit, the end is cut off.
  return truncateText(context2D, soundTexts.join(SOUND_SEPARATOR), maxWidth);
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
  const maxSoundsWidth = bottom.x + bottom.width - toPx(BAR_PADDING) - soundsX;
  context2D.fillStyle = overlayStyle.inkColor;
  context2D.fillText(getSoundsText(context2D, overlayFrame.sounds, maxSoundsWidth), soundsX, middleY);
}

/**
 * Gives the function that draws the overlay for one moment of the montage (`OverlayFrame`) onto a canvas the size of
 * the montage frame (`montageLayout.width` × `montageLayout.height`) and clears what was there before. Text, bars and
 * spacing grow with `montageLayout.unit`. The page must have loaded `styles/tokens.css` and the app's typeface; a
 * canvas does not wait for a font, so await `document.fonts.load` first (`renderMontageOverlayPNGs` does).
 *
 * @param overlayHeader What stays the same for the whole montage.
 */
export function createMontageOverlayPainter(
  context2D: OverlayContext2D,
  overlayHeader: OverlayHeader,
  montageLayout: MontageLayout,
): (overlayFrame: OverlayFrame) => void {
  const pen = createOverlayPen(context2D, montageLayout, overlayHeader.timeZone);
  return (overlayFrame) => {
    context2D.clearRect(0, 0, montageLayout.width, montageLayout.height);
    context2D.textBaseline = "middle";
    drawTopBar(pen, overlayHeader, overlayFrame);
    if (overlayFrame.tiles.length > 0) drawTileLabels(pen, overlayFrame.tiles);
    else drawMessageWithoutVideo(pen, overlayFrame);
    drawBottomBar(pen, overlayFrame);
  };
}
