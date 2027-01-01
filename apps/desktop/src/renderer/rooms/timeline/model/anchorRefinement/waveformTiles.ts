/**
 * Which parts of a file a waveform of fine alignment is made of: tiles as long as the visible stretch, on a grid from
 * the start of the file. Only the tiles around the visible stretch are decoded, so a recording of hours costs no more
 * than one of a minute, and moving the waveform by a view fetches a single new tile.
 */
import { roundToMultiple } from "@feldspur/core/round";
import { MAX_PEAK_BUCKETS } from "@feldspur/core/waveform";

/** A part of a file, in ms from its start. */
export interface MediaRange {
  fromMediaMs: number;
  toMediaMs: number;
}

/**
 * This many tiles are loaded to each side of the tile boundary nearest to the point under the middle line: one that can
 * be seen, and one more, so that it is there before dragging brings it into view.
 */
const LOADED_TILES_PER_SIDE = 2;

/**
 * This many peaks are requested per pixel column: the columns can then start anywhere in the sound and still each
 * gather peaks of their own, exact to an eighth of a pixel.
 */
const PEAKS_PER_COLUMN = 4;

/** The number of peaks grows in steps, so resizing the window by a little does not fetch every waveform again. */
const PEAK_COUNT_STEP = 1024;

/**
 * The tiles to load for a waveform, in the order of the file. Tiles that are entirely outside the file are left out.
 *
 * @param middleLineMediaMs The point of the file under the middle line.
 * @param visibleDurationMs How much time the area shows, and so the length of a tile.
 * @param durationMs The length of the file; `null` while it is not known.
 */
export function getWaveformTileRanges(
  middleLineMediaMs: number,
  visibleDurationMs: number,
  durationMs: number | null,
): MediaRange[] {
  const centerMediaMs = roundToMultiple(middleLineMediaMs, visibleDurationMs);
  return Array.from({ length: 2 * LOADED_TILES_PER_SIDE }, (_, tileIndex) => {
    const fromMediaMs = centerMediaMs + (tileIndex - LOADED_TILES_PER_SIDE) * visibleDurationMs;
    return { fromMediaMs, toMediaMs: fromMediaMs + visibleDurationMs };
  }).filter((tile) => tile.fromMediaMs >= 0 && (durationMs === null || tile.fromMediaMs < durationMs));
}

/**
 * The stretch of the file that can come into view before other tiles are loaded: the one that decides how high the
 * waveform is drawn. It does not follow every move, so the waveform keeps its height while it is dragged.
 */
export function getReachableMediaRange(middleLineMediaMs: number, visibleDurationMs: number): MediaRange {
  const centerMediaMs = roundToMultiple(middleLineMediaMs, visibleDurationMs);
  return { fromMediaMs: centerMediaMs - visibleDurationMs, toMediaMs: centerMediaMs + visibleDurationMs };
}

/**
 * How many peaks a tile is asked for.
 *
 * @param visibleColumnCount How many device pixels wide the visible stretch is; a tile is as long.
 */
export function getTilePeakCount(visibleColumnCount: number): number {
  const wantedPeakCount = Math.ceil((visibleColumnCount * PEAKS_PER_COLUMN) / PEAK_COUNT_STEP) * PEAK_COUNT_STEP;
  return Math.min(MAX_PEAK_BUCKETS, wantedPeakCount);
}

/** Whether two parts of a file have any stretch in common. */
export function overlapsMediaRange(first: MediaRange, second: MediaRange): boolean {
  return first.fromMediaMs < second.toMediaMs && second.fromMediaMs < first.toMediaMs;
}
