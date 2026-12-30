/**
 * How a waveform of fine alignment stands in its picture: the height of every pixel column, scaled for its own
 * recording.
 */
import { getPeakLevel, type Peaks, type WaveformScale } from "@feldspur/core/waveform";
import { overlapsMediaRange, type MediaRange } from "./waveformTiles.ts";

/**
 * The pixel columns a waveform is divided into, counted from where its picture begins while the waveform is not moved.
 * They belong to the sound and move with it: so a peak keeps its shape while it is dragged, instead of flickering
 * between two columns of the screen.
 */
export interface WaveformColumnGrid {
  /** Where column 0 begins, in ms from the start of the file; may lie before it. */
  originMediaMs: number;
  /** How much time a column covers. */
  columnDurationMs: number;
}

/** How high a waveform stands in a run of columns of its grid. */
export interface WaveformShape {
  /** The column of the grid that `columnLevels` begins with; may be negative. */
  firstColumn: number;
  /** The height in each column, 0 … 1. */
  columnLevels: Float32Array;
}

/**
 * A stretch whose loudest sound is quieter than this is not raised to the full height: what is nearly silent stays
 * low instead of looking like noise.
 */
const QUIETEST_FULL_HEIGHT_DB = -30;
const QUIETEST_FULL_HEIGHT_AMPLITUDE = 10 ** (QUIETEST_FULL_HEIGHT_DB / 20);

/**
 * On the dB scale a waveform shows this much below its loudest sound. The same for every recording: only so do two
 * recordings of one sound, one loud and one quiet, get the same shape and can be laid on each other.
 */
const SHOWN_LEVEL_RANGE_DB = 50;

/**
 * The shape of a waveform as its picture shows it. Every column has the loudest sample of its own stretch of time and
 * of no other: a click of two milliseconds stays a peak however long the visible stretch is, and a pause between two
 * syllables stays a valley. Nothing is smoothed.
 *
 * Each recording is scaled by itself, by the loudest sound of what can come into view: a quiet recorder stands as high
 * as a loud camera, and a bang further away does not press down what one is looking at. Near silence is raised only so
 * far (`QUIETEST_FULL_HEIGHT_DB`).
 *
 * @param tiles The peaks that are loaded (`getWaveformTileRanges`), in the order of the file; columns between and
 *   beside them stay empty.
 * @param reachableMediaRange The stretch whose loudest sound reaches the full height (`getReachableMediaRange`).
 */
export function getWaveformShape(
  tiles: Peaks[],
  columnGrid: WaveformColumnGrid,
  reachableMediaRange: MediaRange,
  scale: WaveformScale,
): WaveformShape {
  const [firstTile, lastTile] = [tiles[0], tiles.at(-1)];
  if (!firstTile || !lastTile) return { firstColumn: 0, columnLevels: new Float32Array(0) };
  const firstColumn = Math.floor(toGridColumns(firstTile.fromMediaMs, columnGrid));
  const endColumn = Math.ceil(toGridColumns(lastTile.toMediaMs, columnGrid));
  const columnAmplitudes = new Float32Array(endColumn - firstColumn);
  for (const tile of tiles) gatherColumnAmplitudes(tile, columnGrid, firstColumn, columnAmplitudes);
  const loudestAmplitude = getLoudestAmplitude(tiles, reachableMediaRange);
  // Louder than what can come into view is only what cannot: `getPeakLevel` cuts it at the full height.
  return {
    firstColumn,
    columnLevels: columnAmplitudes.map((amplitude) =>
      getPeakLevel(amplitude / loudestAmplitude, scale, -SHOWN_LEVEL_RANGE_DB),
    ),
  };
}

/** The magnitude of the loudest sample of a peak, 0 … 1. */
export function getPeakAmplitude(peaks: Peaks, peakIndex: number): number {
  return Math.max(-peaks.min[peakIndex]!, peaks.max[peakIndex]!);
}

/**
 * Raises each column to the loudest sample (as its magnitude) of the peaks that fall into it. A peak counts for the one
 * column its middle lies in, so no value spreads to its neighbours. Only a peak that is wider than a column, from a
 * coarser view that is still shown while the finer one loads, counts for every column whose middle it covers.
 */
function gatherColumnAmplitudes(
  tile: Peaks,
  columnGrid: WaveformColumnGrid,
  firstColumn: number,
  columnAmplitudes: Float32Array,
): void {
  const tileStartColumns = toGridColumns(tile.fromMediaMs, columnGrid) - firstColumn;
  const peakWidthColumns = tile.bucketMs / columnGrid.columnDurationMs;
  for (let peakIndex = 0; peakIndex < tile.max.length; peakIndex++) {
    const amplitude = getPeakAmplitude(tile, peakIndex);
    const startColumns = tileStartColumns + peakIndex * peakWidthColumns;
    const middleColumn = Math.floor(startColumns + peakWidthColumns / 2);
    const isWiderThanColumn = peakWidthColumns > 1;
    const fromColumn = isWiderThanColumn ? Math.max(0, Math.round(startColumns)) : middleColumn;
    const toColumn = isWiderThanColumn ? Math.round(startColumns + peakWidthColumns) - 1 : middleColumn;
    for (let column = fromColumn; column <= toColumn && column < columnAmplitudes.length; column++) {
      columnAmplitudes[column] = Math.max(columnAmplitudes[column]!, amplitude);
    }
  }
}

/** Where a point of the file lies on the grid, in columns; the fraction says where within its column. */
function toGridColumns(mediaMs: number, { originMediaMs, columnDurationMs }: WaveformColumnGrid): number {
  return (mediaMs - originMediaMs) / columnDurationMs;
}

/** The loudest sample of the tiles that reach into a range, but at least what `QUIETEST_FULL_HEIGHT_DB` allows. */
function getLoudestAmplitude(tiles: Peaks[], mediaRange: MediaRange): number {
  let loudestAmplitude = QUIETEST_FULL_HEIGHT_AMPLITUDE;
  for (const tile of tiles) {
    if (!overlapsMediaRange(tile, mediaRange)) continue;
    for (let peakIndex = 0; peakIndex < tile.max.length; peakIndex++) {
      loudestAmplitude = Math.max(loudestAmplitude, getPeakAmplitude(tile, peakIndex));
    }
  }
  return loudestAmplitude;
}
