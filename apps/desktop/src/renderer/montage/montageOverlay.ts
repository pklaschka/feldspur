/**
 * The overlays of the montage, only for matching: at the top day and time of day, the episode, the session and the
 * montage ID; in each video cell the short label, file and position in the original; at the bottom the running audio
 * sources. Drawn on a canvas in the UI, because the LGPL build of FFmpeg cannot set text. The main area stays
 * transparent, the videos lie beneath it.
 *
 * Areas and cells come from `packages/media/src/montage/layout.shared.ts` (`getMontageLayout`, `getVideoTiles`), by which FFmpeg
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
  /** Pixels in the frame of 1280 × 720, in which the measures here are written, as pixels of this format. */
  toPx: (lengthAt720pPx: number) => number;
  /** Sets the size of the text (as for `toPx`) and its weight; without one it is `REGULAR_WEIGHT`. */
  setFont: (fontSizeAt720pPx: number, weight?: number) => void;
  /** Day, time of day and time zone of a moment (`createMomentFormatter`). */
  formatMoment: ReturnType<typeof createMomentFormatter>;
}

// Every measure called `…_AT_720P_PX` is in pixels of a frame of 1280 × 720. `toPx` and `setFont` turn it into pixels
// of the format that is drawn; only those may go to the canvas.

const REGULAR_WEIGHT = 400;
const MEDIUM_WEIGHT = 500;
const STRONG_WEIGHT = 600;
const BOLD_WEIGHT = 700;

/** Distance of the text in the bars from the edge of the frame. */
const BAR_PADDING_AT_720P_PX = 16;

// The bar at the top.
const MONTAGE_ID_FONT_SIZE_AT_720P_PX = 14;
const MOMENT_FONT_SIZE_AT_720P_PX = 28;
const EPISODE_TITLE_FONT_SIZE_AT_720P_PX = 15;
const SESSION_FONT_SIZE_AT_720P_PX = 14;
/** Between day and time of day and the title of the episode. */
const MOMENT_GAP_AT_720P_PX = 18;
/** At least this much between the title of the episode and the session, and between the session and the montage ID. */
const SESSION_GAP_AT_720P_PX = 14;
/** Less room than this holds no word of the session's title: an “…” alone would say nothing. */
const MIN_SESSION_TITLE_WIDTH_AT_720P_PX = 40;

// The label of a video, a box at the bottom left of its cell.
const TILE_LABEL_FONT_SIZE_AT_720P_PX = 14;
const TILE_LABEL_HEIGHT_AT_720P_PX = 26;
/** Between the text of the label and the left and right edge of its box. */
const TILE_LABEL_PADDING_AT_720P_PX = 8;
/** Between the box and the left edge of the cell. */
const TILE_LABEL_MARGIN_LEFT_AT_720P_PX = 6;
/** Between the box and the bottom of the cell. */
const TILE_LABEL_MARGIN_BOTTOM_AT_720P_PX = 8;
/** Between the text of the label and the left edge of the cell; the longest label keeps as much at the right. */
const TILE_LABEL_TEXT_INSET_AT_720P_PX = TILE_LABEL_MARGIN_LEFT_AT_720P_PX + TILE_LABEL_PADDING_AT_720P_PX;

// The main area while no video runs.
const CARD_TITLE_FONT_SIZE_AT_720P_PX = 30;
/** The title of a card stands this far above the first line of its text. */
const CARD_TITLE_DISTANCE_AT_720P_PX = 50;
const CARD_TEXT_FONT_SIZE_AT_720P_PX = 20;
const CARD_LINE_HEIGHT_AT_720P_PX = 30;
/** Kept free beside the text of a card, left and right together. */
const CARD_SIDE_SPACE_AT_720P_PX = 240;
/** Kept free below the text of a card. */
const CARD_BOTTOM_SPACE_AT_720P_PX = 16;
/** A card shows at most this many lines of text, fewer where the main area is lower. */
const MAX_CARD_LINES = 6;
const NO_VIDEO_FONT_SIZE_AT_720P_PX = 22;

// The bar at the bottom.
const BOTTOM_BAR_FONT_SIZE_AT_720P_PX = 13;
/** The line that parts the bar from the main area. */
const BOTTOM_BAR_LINE_WIDTH_AT_720P_PX = 1;
/** Where the audio sources begin, from the left edge of the frame: behind the word “Ton”. */
const SOUNDS_INSET_AT_720P_PX = 52;
/** Between two audio sources. */
const SOUND_SEPARATOR = "   ·   ";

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

function createOverlayPen(context2D: OverlayContext2D, montageLayout: MontageLayout, timeZone: string): OverlayPen {
  const overlayStyle = getOverlayStyle();
  const toPx = (lengthAt720pPx: number) => lengthAt720pPx * montageLayout.unit;
  const setFont = (fontSizeAt720pPx: number, weight = REGULAR_WEIGHT) => {
    context2D.font = `${weight} ${toPx(fontSizeAt720pPx)}px ${overlayStyle.fontFamily}`;
  };
  return { context2D, montageLayout, overlayStyle, toPx, setFont, formatMoment: createMomentFormatter(timeZone) };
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

  setFont(MONTAGE_ID_FONT_SIZE_AT_720P_PX, STRONG_WEIGHT);
  const { montageId } = overlayHeader;
  const montageIdX = top.x + top.width - toPx(BAR_PADDING_AT_720P_PX) - context2D.measureText(montageId).width;
  context2D.fillStyle = overlayStyle.inkColor;
  context2D.fillText(montageId, montageIdX, middleY);

  setFont(MOMENT_FONT_SIZE_AT_720P_PX, STRONG_WEIGHT);
  const momentX = top.x + toPx(BAR_PADDING_AT_720P_PX);
  const momentText = formatMoment(overlayFrame);
  context2D.fillText(momentText, momentX, middleY);
  const titleX = momentX + context2D.measureText(momentText).width + toPx(MOMENT_GAP_AT_720P_PX);

  setFont(SESSION_FONT_SIZE_AT_720P_PX);
  const sessionEndX = montageIdX - toPx(SESSION_GAP_AT_720P_PX);
  const montageModeWidth = context2D.measureText(overlayHeader.montageModeLabel).width;
  setFont(EPISODE_TITLE_FONT_SIZE_AT_720P_PX, STRONG_WEIGHT);
  const title = truncateText(
    context2D,
    overlayFrame.title,
    sessionEndX - montageModeWidth - toPx(SESSION_GAP_AT_720P_PX) - titleX,
  );
  context2D.fillStyle = overlayFrame.kind === "episode" ? overlayStyle.episodeColor : overlayStyle.mutedColor;
  context2D.fillText(title, titleX, middleY);
  const titleEndX = titleX + context2D.measureText(title).width;

  setFont(SESSION_FONT_SIZE_AT_720P_PX);
  const sessionText = getSessionText(pen, overlayHeader, sessionEndX - titleEndX - toPx(SESSION_GAP_AT_720P_PX));
  context2D.fillStyle = overlayStyle.mutedColor;
  context2D.fillText(sessionText, sessionEndX - context2D.measureText(sessionText).width, middleY);
}

/**
 * “Wochenmarkt · Echtzeit” as far as it fits. Only the title is cut off or left out: whether the montage is in real
 * time or cut by episodes decides what a position in the video means.
 */
function getSessionText({ context2D, toPx }: OverlayPen, overlayHeader: OverlayHeader, maxWidth: number): string {
  const { title, montageModeLabel } = overlayHeader;
  const titleRoomWidth = maxWidth - context2D.measureText(` · ${montageModeLabel}`).width;
  if (context2D.measureText(title).width > titleRoomWidth && titleRoomWidth < toPx(MIN_SESSION_TITLE_WIDTH_AT_720P_PX))
    return montageModeLabel;
  return `${truncateText(context2D, title, titleRoomWidth)} · ${montageModeLabel}`;
}

/** Where each running video comes from, at the bottom left of its cell. */
function drawTileLabels(pen: OverlayPen, tiles: readonly OverlayMedia[]): void {
  const { context2D, montageLayout, overlayStyle, toPx, setFont } = pen;
  setFont(TILE_LABEL_FONT_SIZE_AT_720P_PX, STRONG_WEIGHT);
  for (const [tileIndex, tileBox] of getVideoTiles(tiles.length, montageLayout).entries()) {
    const overlayMedia = tiles[tileIndex];
    if (!overlayMedia) continue;
    const maxLabelWidth = tileBox.width - toPx(2 * TILE_LABEL_TEXT_INSET_AT_720P_PX);
    const wholeLabel = formatOverlayMedia(overlayMedia);
    const label =
      context2D.measureText(wholeLabel).width <= maxLabelWidth
        ? wholeLabel
        : getShortOverlayMediaText(context2D, overlayMedia, maxLabelWidth);
    const tileBottomY = tileBox.y + tileBox.height;
    context2D.fillStyle = overlayStyle.barColor;
    context2D.fillRect(
      tileBox.x + toPx(TILE_LABEL_MARGIN_LEFT_AT_720P_PX),
      tileBottomY - toPx(TILE_LABEL_MARGIN_BOTTOM_AT_720P_PX + TILE_LABEL_HEIGHT_AT_720P_PX),
      context2D.measureText(label).width + toPx(2 * TILE_LABEL_PADDING_AT_720P_PX),
      toPx(TILE_LABEL_HEIGHT_AT_720P_PX),
    );
    context2D.fillStyle = overlayStyle.inkColor;
    context2D.fillText(
      label,
      tileBox.x + toPx(TILE_LABEL_TEXT_INSET_AT_720P_PX),
      tileBottomY - toPx(TILE_LABEL_MARGIN_BOTTOM_AT_720P_PX + TILE_LABEL_HEIGHT_AT_720P_PX / 2),
    );
  }
}

/** “V-01 Kamera Stativ · C0001.MP4 · 0:12:34” */
function formatOverlayMedia({ label, fileName, atMediaMs }: OverlayMedia) {
  return `${label} · ${fileName} · ${formatMediaPosition(atMediaMs)}`;
}

/** A position in a file as h:mm:ss: only seconds that have passed count, as on a running clock. */
function formatMediaPosition(atMediaMs: number) {
  return formatHms(Math.floor(atMediaMs / SECOND_DURATION_MS) * SECOND_DURATION_MS);
}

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

/** What stands in the main area while no video runs: the text of the card, or that there is only sound or nothing. */
function drawMessageWithoutVideo(pen: OverlayPen, overlayFrame: OverlayFrame): void {
  const { context2D, montageLayout, overlayStyle, toPx, setFont } = pen;
  const { main } = montageLayout;
  const centerX = main.x + main.width / 2;
  const centerY = main.y + main.height / 2;
  context2D.textAlign = "center";
  if (overlayFrame.kind === "card") {
    setFont(CARD_TITLE_FONT_SIZE_AT_720P_PX, BOLD_WEIGHT);
    context2D.fillStyle = overlayStyle.inkColor;
    context2D.fillText(overlayFrame.title, centerX, centerY - toPx(CARD_TITLE_DISTANCE_AT_720P_PX));
    setFont(CARD_TEXT_FONT_SIZE_AT_720P_PX);
    context2D.fillStyle = overlayStyle.mutedColor;
    const roomHeight = main.y + main.height - centerY - toPx(CARD_BOTTOM_SPACE_AT_720P_PX);
    const lineCount = Math.max(
      1,
      Math.min(MAX_CARD_LINES, Math.floor(roomHeight / toPx(CARD_LINE_HEIGHT_AT_720P_PX)) + 1),
    );
    const lines = getTextLines(context2D, overlayFrame.body, main.width - toPx(CARD_SIDE_SPACE_AT_720P_PX)).slice(
      0,
      lineCount,
    );
    for (const [lineIndex, line] of lines.entries())
      context2D.fillText(line, centerX, centerY + lineIndex * toPx(CARD_LINE_HEIGHT_AT_720P_PX));
  } else {
    setFont(NO_VIDEO_FONT_SIZE_AT_720P_PX, MEDIUM_WEIGHT);
    context2D.fillStyle = overlayStyle.mutedColor;
    context2D.fillText(overlayFrame.sounds.length > 0 ? "Nur Ton" : "Keine Aufnahme", centerX, centerY);
  }
  context2D.textAlign = "left";
}

/** The running audio sources without a picture of their own, or where the sound comes from otherwise. */
function drawBottomBar(pen: OverlayPen, overlayFrame: OverlayFrame): void {
  const { context2D, montageLayout, overlayStyle, toPx, setFont } = pen;
  const { bottom } = montageLayout;
  const textX = bottom.x + toPx(BAR_PADDING_AT_720P_PX);
  const middleY = bottom.y + bottom.height / 2;
  context2D.fillStyle = overlayStyle.barColor;
  context2D.fillRect(bottom.x, bottom.y, bottom.width, bottom.height);
  context2D.fillStyle = overlayStyle.lineColor;
  context2D.fillRect(bottom.x, bottom.y, bottom.width, Math.max(1, Math.round(toPx(BOTTOM_BAR_LINE_WIDTH_AT_720P_PX))));
  setFont(BOTTOM_BAR_FONT_SIZE_AT_720P_PX);
  if (overlayFrame.sounds.length === 0) {
    context2D.fillStyle = overlayStyle.mutedColor;
    context2D.fillText(overlayFrame.tiles.length > 0 ? "Ton aus den Videos" : "Kein Ton", textX, middleY);
    return;
  }
  context2D.fillStyle = overlayStyle.audioColor;
  context2D.fillText("Ton", textX, middleY);
  const soundsX = bottom.x + toPx(SOUNDS_INSET_AT_720P_PX);
  const maxSoundsWidth = bottom.x + bottom.width - toPx(BAR_PADDING_AT_720P_PX) - soundsX;
  context2D.fillStyle = overlayStyle.inkColor;
  context2D.fillText(getSoundsText(context2D, overlayFrame.sounds, maxSoundsWidth), soundsX, middleY);
}

/**
 * The audio sources in one line no wider than `maxWidth`: whole if they fit, otherwise without the devices, and if
 * that is still too long, with the names of the files cut off, so that short label and position of every source stay.
 */
function getSoundsText(context2D: OverlayContext2D, sounds: readonly OverlayMedia[], maxWidth: number): string {
  const fits = (text: string) => context2D.measureText(text).width <= maxWidth;
  const wholeText = sounds.map(formatOverlayMedia).join(SOUND_SEPARATOR);
  if (fits(wholeText)) return wholeText;
  const textWithoutDevices = sounds
    .map((sound) => getShortOverlayMediaText(context2D, sound, maxWidth))
    .join(SOUND_SEPARATOR);
  if (fits(textWithoutDevices)) return textWithoutDevices;
  const textWithShortenedFileNames = shortenFileNamesToFit(context2D, sounds, maxWidth).join(SOUND_SEPARATOR);
  // Only with so many sources that not even their short labels and positions fit, the end is cut off.
  return truncateText(context2D, textWithShortenedFileNames, maxWidth);
}

/**
 * The audio sources without the devices, the names of the files cut off so far that together they fit into one line no
 * wider than `maxWidth`: each source gets the same share of the line, and what a short one leaves goes to the longer
 * ones.
 *
 * @returns One text per source, in the order of `sounds`.
 */
function shortenFileNamesToFit(
  context2D: OverlayContext2D,
  sounds: readonly OverlayMedia[],
  maxWidth: number,
): string[] {
  const getWidth = (text: string) => context2D.measureText(text).width;
  const getWidthWithoutDevice = (sound: OverlayMedia) => getWidth(getShortOverlayMediaText(context2D, sound, maxWidth));
  const soundsFromShortest = sounds.toSorted((a, b) => getWidthWithoutDevice(a) - getWidthWithoutDevice(b));
  let roomWidth = maxWidth - (sounds.length - 1) * getWidth(SOUND_SEPARATOR);
  const textBySound = new Map<OverlayMedia, string>();
  for (const sound of soundsFromShortest) {
    // Whole pixels, so that sums of rounded widths do not push the line over its edge.
    const maxSoundTextWidth = Math.floor(roomWidth / (sounds.length - textBySound.size));
    const soundText = getShortOverlayMediaText(context2D, sound, maxSoundTextWidth);
    textBySound.set(sound, soundText);
    roomWidth -= getWidth(soundText);
  }
  return sounds.map((sound) => textBySound.get(sound)!);
}
