/**
 * Layout of the montage frame, shared by ffmpeg, the overlays, the preview in the app
 * and the Resolve edit list. Without Node dependencies, so the UI can use it.
 *
 * The video only shows what is needed for matching: at the top time of day, session and montage ID,
 * in the middle the running videos (simultaneous ones side by side) with their origin, at the bottom
 * the running audio sources. Photos and diary are in the session transcript, not in the video.
 *
 * Context: export of a session. Used by `packages/media/src/montage/montage-video.ts` (ffmpeg),
 * `packages/media/src/montage/fcpxml.ts` (Resolve edit list) and, via `@feldspur/media/layout`, by the UI for the overlays and
 * the preview (rooms “Ausgabe” and “Vorschau”).
 * Whoever changes dimensions here changes all of them at once.
 *
 * Resolution, frame rate and quality are selectable (issue #250, `MontageFormat`): all dimensions derive from
 * `getMontageLayout`.
 */
import { roundToMultiple } from "@feldspur/core/round";
import { isMontageQuality, type MontageQuality } from "@feldspur/core/montage";
export { MONTAGE_QUALITIES, type MontageQuality } from "@feldspur/core/montage";

/** Whose sound the montage video and the edit list play: all running devices on top of each other, or the main source. */
export type AudioMixSetting = "all" | "main";

/** Resolution, frame rate and quality level of the montage video; applies per project (`ProjectExportDefaults`). */
export interface MontageFormat {
  /** Frame height in pixels, one of `RESOLUTIONS`. */
  height: number;
  /**
   * Frames per second, one of `FRAME_RATES`; the boundaries of the shots (`MontageShot.startFrame`/`endFrame`) depend
   * on it too.
   */
  fps: number;
  /** Quality level: how much the encoder saves; neither the layout nor the montage ID depends on it. */
  quality: MontageQuality;
}

/** Rectangle in the montage frame, in pixels from the top left corner. */
export interface Box {
  x: number;
  y: number;
  width: number;
  height: number;
}

/** Layout of the frame in one format: dimensions, frame rate, areas and the scale for text and bars. */
export interface MontageLayout {
  /** Width and height of the montage frame in pixels. */
  width: number;
  height: number;
  fps: number;
  /**
   * Scale for text, bars and spacing, relative to 1280 × 720 (1 there). Below 720 it does not shrink as far as the
   * frame, otherwise time of day and montage ID would become unreadable; above 720 it grows along.
   */
  unit: number;
  /** Header (`top`), main area for the videos (`main`), footer for the audio (`bottom`). */
  top: Box;
  main: Box;
  bottom: Box;
}

/** Selectable frame heights of the montage video (issue #250); the width follows at 16:9. */
export const RESOLUTIONS = [360, 540, 720, 1080] as const;
/** Selectable frame rates of the montage video, in frames per second (issue #250). */
export const FRAME_RATES = [10, 15, 25, 30] as const;

/** As before: 1280 × 720 at 25 frames per second, balanced quality. */
export const DEFAULT_FORMAT: MontageFormat = { height: 720, fps: 25, quality: "balanced" };

/** How `formatText` names the quality levels; the balanced one goes without saying. */
const QUALITY_TEXT = {
  small: ", Qualität klein",
  balanced: "",
  high: ", Qualität hoch",
} as const satisfies Record<MontageQuality, string>;

/** Smallest scale for text and bars: at 640 × 360 the montage ID is still a good 11 pixels high with it. */
const MIN_U = 0.8;

/** At most this many videos side by side at the same time. */
export const MAX_TILES = 4;

/** A stored or passed value as a valid format; anything unknown falls back to the default per part. */
export function toValidMontageFormat(value: unknown): MontageFormat {
  const given = (value ?? {}) as Partial<Record<keyof MontageFormat, unknown>>;
  const pick = (list: readonly number[], requested: unknown, fallback: number) =>
    typeof requested === "number" && list.includes(requested) ? requested : fallback;
  return {
    height: pick(RESOLUTIONS, given.height, DEFAULT_FORMAT.height),
    fps: pick(FRAME_RATES, given.fps, DEFAULT_FORMAT.fps),
    quality: isMontageQuality(given.quality) ? given.quality : DEFAULT_FORMAT.quality,
  };
}

/** Width for a frame height (16:9, even). */
export function getWidthFor(height: number): number {
  return roundToMultiple((height * 16) / 9, 2);
}

/**
 * How the exported files name the format: “1280 × 720, 25 Bilder/s”. Another quality than the balanced one is added
 * (“1280 × 720, 25 Bilder/s, Qualität hoch”).
 */
export function formatText(format: MontageFormat): string {
  return `${getWidthFor(format.height)} × ${format.height}, ${format.fps} Bilder/s${QUALITY_TEXT[format.quality]}`;
}

/** Layout of the montage frame in format `format`; in the default format exactly as before issue #250. */
export function getMontageLayout(format: MontageFormat = DEFAULT_FORMAT): MontageLayout {
  const height = format.height;
  const width = getWidthFor(height);
  const unit = Math.max(MIN_U, height / 720);
  // Even heights, so ffmpeg places the cells without rounding (yuv420p).
  const top = roundToEven(52 * unit);
  const bottom = roundToEven(36 * unit);
  return {
    width: width,
    height: height,
    fps: format.fps,
    unit: unit,
    top: { x: 0, y: 0, width: width, height: top },
    main: { x: 0, y: top, width: width, height: height - top - bottom },
    bottom: { x: 0, y: height - bottom, width: width, height: bottom },
  };
}

/**
 * Cells for simultaneous videos in the main area: one fills it, two stand side by side,
 * three and four in a 2 × 2 grid. Even dimensions, so ffmpeg places them without rounding.
 */
export function getVideoTiles(tileCount: number, layout: MontageLayout = getMontageLayout()): Box[] {
  const main = layout.main;
  if (tileCount <= 1) return [{ ...main }];
  const tileWidth = Math.floor(main.width / 2 / 2) * 2;
  if (tileCount === 2) {
    // 16:9 side by side, vertically centred.
    const tileHeight = Math.floor((tileWidth * 9) / 16 / 2) * 2;
    const tileTop = main.y + roundToEven((main.height - tileHeight) / 2);
    return [
      { x: main.x, y: tileTop, width: tileWidth, height: tileHeight },
      { x: main.x + tileWidth, y: tileTop, width: tileWidth, height: tileHeight },
    ];
  }
  const tileHeight = Math.floor(main.height / 2 / 2) * 2;
  return Array.from({ length: Math.min(tileCount, MAX_TILES) }, (_, tileIndex) => ({
    x: main.x + (tileIndex % 2) * tileWidth,
    y: main.y + Math.floor(tileIndex / 2) * tileHeight,
    width: tileWidth,
    height: tileHeight,
  }));
}

function roundToEven(size: number) {
  return roundToMultiple(size, 2);
}
