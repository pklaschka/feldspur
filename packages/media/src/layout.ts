/**
 * Layout of the montage frame, shared by ffmpeg, the overlays, the preview in the app
 * and the Resolve edit list. Without Node dependencies, so the UI can use it.
 *
 * The video only shows what is needed for matching: at the top time of day, session and montage ID,
 * in the middle the running videos (simultaneous ones side by side) with their origin, at the bottom
 * the running audio sources. Photos and diary are in the session transcript, not in the video.
 *
 * Context: “Ausgeben” (export) step. Used by `packages/media/src/montage-video.ts` (ffmpeg),
 * `packages/media/src/fcpxml.ts` (Resolve edit list) and, via `@feldspur/media/layout`, by the UI:
 * `apps/desktop/src/renderer/overlay.ts` (overlays) and `apps/desktop/src/renderer/watch/player.ts` (preview in the
 * “Vorschau” step).
 * Whoever changes dimensions here changes all four at once.
 *
 * Resolution and frame rate are selectable (issue #250, `MontageFormat`): all dimensions derive from `montageLayout`.
 */
/** Selectable frame heights of the montage video (issue #250); the width follows at 16:9. */
export const RESOLUTIONS = [360, 540, 720, 1080] as const;
/** Selectable frame rates of the montage video, in frames per second (issue #250). */
export const FRAME_RATES = [10, 15, 25, 30] as const;

/** Resolution and frame rate of the montage video; applies per project and is remembered in the project file. */
export interface MontageFormat {
  /** Frame height in pixels, one of `RESOLUTIONS`. */
  height: number;
  /** Frames per second, one of `FRAME_RATES`; the boundaries of the pieces (`Piece.f0`/`f1`) depend on it too. */
  fps: number;
}

/** As before: 1280 × 720 at 25 frames per second. */
export const DEFAULT_FORMAT: MontageFormat = { height: 720, fps: 25 };

/** A stored or passed value as a valid format; anything unknown falls back to the default per part. */
export function toValidMontageFormat(value: unknown): MontageFormat {
  const v = (value ?? {}) as Partial<Record<keyof MontageFormat, unknown>>;
  const pick = (list: readonly number[], x: unknown, fallback: number) =>
    typeof x === "number" && list.includes(x) ? x : fallback;
  return {
    height: pick(RESOLUTIONS, v.height, DEFAULT_FORMAT.height),
    fps: pick(FRAME_RATES, v.fps, DEFAULT_FORMAT.fps),
  };
}

/** Is this the default? Then everything that depends on it (cache, estimate) stays as before issue #250. */
export const isDefaultFormat = (format: MontageFormat): boolean =>
  format.height === DEFAULT_FORMAT.height && format.fps === DEFAULT_FORMAT.fps;

/** Width for a frame height (16:9, even). */
export const widthOf = (height: number): number => Math.round((height * 16) / 9 / 2) * 2;

/**
 * “1280 × 720, 25 Bilder/s”: this is how the format appears in the LIESMICH and in the comparison “damals …, jetzt …”.
 */
export const formatText = (format: MontageFormat): string =>
  `${widthOf(format.height)} × ${format.height}, ${format.fps} Bilder/s`;

/** Rectangle in the montage frame, in pixels from the top left corner. */
export interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** Layout of the frame in one format: dimensions, frame rate, areas and the scale for text and bars. */
export interface MontageLayout {
  /** Width and height of the montage frame in pixels. */
  w: number;
  h: number;
  fps: number;
  /**
   * Scale for text, bars and spacing, relative to 1280 × 720 (1 there). Below 720 it does not shrink as far as the
   * frame, otherwise time of day and montage ID would become unreadable; above 720 it grows along.
   */
  u: number;
  /** Header (`top`), main area for the videos (`main`), footer for the audio (`bottom`). */
  top: Box;
  main: Box;
  bottom: Box;
}

/** Smallest scale for text and bars: at 640 × 360 the montage ID is still a good 11 pixels high with it. */
const MIN_U = 0.8;
const even = (n: number) => Math.round(n / 2) * 2;

/** Layout of the montage frame in format `f`; in the default format exactly as before issue #250. */
export function montageLayout(format: MontageFormat = DEFAULT_FORMAT): MontageLayout {
  const h = format.height;
  const w = widthOf(h);
  const u = Math.max(MIN_U, h / 720);
  // Even heights, so ffmpeg places the cells without rounding (yuv420p).
  const top = even(52 * u);
  const bottom = even(36 * u);
  return {
    w,
    h,
    fps: format.fps,
    u,
    top: { x: 0, y: 0, w, h: top },
    main: { x: 0, y: top, w, h: h - top - bottom },
    bottom: { x: 0, y: h - bottom, w, h: bottom },
  };
}

/** At most this many videos side by side at the same time. */
export const MAX_TILES = 4;

/**
 * Cells for simultaneous videos in the main area: one fills it, two stand side by side,
 * three and four in a 2 × 2 grid. Even dimensions, so ffmpeg places them without rounding.
 */
export function videoTiles(n: number, layout: MontageLayout = montageLayout()): Box[] {
  const m = layout.main;
  if (n <= 1) return [{ ...m }];
  const w = Math.floor(m.w / 2 / 2) * 2;
  if (n === 2) {
    // 16:9 side by side, vertically centred.
    const h = Math.floor((w * 9) / 16 / 2) * 2;
    const y = m.y + even((m.h - h) / 2);
    return [
      { x: m.x, y, w, h },
      { x: m.x + w, y, w, h },
    ];
  }
  const h = Math.floor(m.h / 2 / 2) * 2;
  return Array.from({ length: Math.min(n, MAX_TILES) }, (_, i) => ({
    x: m.x + (i % 2) * w,
    y: m.y + Math.floor(i / 2) * h,
    w,
    h,
  }));
}
