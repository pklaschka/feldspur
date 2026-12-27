/**
 * How a waveform of fine alignment stands in its picture: the height of every pixel column, scaled for its own
 * recording, and the envelope that is painted from it.
 */
import { getPeakLevel, type Peaks, type WaveformScale } from "@feldspur/core/waveform";
import { WAVEFORM_PICTURE_OVERSCAN_FACTOR, type getPictureMediaRange } from "./anchorRefinement.ts";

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
 * This many views around the middle of the picture decide the scale: what can come into view before the picture is
 * fetched anew, as the point under the line lies at most half a view from the middle.
 */
const SCALED_VIEW_COUNT = 2;

/**
 * The shape of a waveform as its picture shows it: how high the waveform stands in each pixel column, 0 … 1. Each
 * recording is scaled by itself, by the loudest sound of what can come into view: a quiet recorder stands as high as a
 * loud camera, and a bang further away does not press down what one is looking at. It is not scaled by the visible part
 * alone, as the waveform would then change its height while it is dragged. Near silence is raised only so far
 * (`QUIETEST_FULL_HEIGHT_DB`).
 *
 * @param peaks The peaks of the file around the picture; `null` while they load.
 * @param pictureMediaRange The part of the file the picture covers (`getPictureMediaRange`); pixel columns outside
 *   the peaks stay empty.
 * @param columnCount How many pixel columns the picture is wide.
 */
export function getWaveformShape(
  peaks: Peaks | null,
  pictureMediaRange: ReturnType<typeof getPictureMediaRange>,
  columnCount: number,
  scale: WaveformScale,
): Float32Array {
  const amplitudes = getColumnAmplitudes(peaks, pictureMediaRange, columnCount);
  const scaledColumnCount = (columnCount * SCALED_VIEW_COUNT) / WAVEFORM_PICTURE_OVERSCAN_FACTOR;
  const firstScaledColumn = Math.floor((columnCount - scaledColumnCount) / 2);
  const loudestAmplitude = amplitudes
    .subarray(firstScaledColumn, columnCount - firstScaledColumn)
    .reduce((loudest, amplitude) => Math.max(loudest, amplitude), QUIETEST_FULL_HEIGHT_AMPLITUDE);
  // Louder than what can come into view is only what cannot: `getPeakLevel` cuts it at the full height.
  return amplitudes.map((amplitude) => getPeakLevel(amplitude / loudestAmplitude, scale, -SHOWN_LEVEL_RANGE_DB));
}

/**
 * The envelope of a waveform's shape: dips narrower than `dipColumnCount` columns are filled, everything else stays
 * as and where it is. Seen closely, sound falls to nothing between any two swings, and a line that follows every
 * swing is a thicket in which nothing can be compared.
 */
export function fillNarrowDips(waveformShape: Float32Array, dipColumnCount: number): Float32Array {
  const radius = Math.floor(dipColumnCount / 2);
  if (radius < 1) return waveformShape;
  // Raised to the highest neighbour, then lowered to the lowest: the edges come back to where they were.
  return pickAmongNeighbours(pickAmongNeighbours(waveformShape, radius, Math.max), radius, Math.min);
}

/** The loudest sample (as its magnitude, 0 … 1) in each pixel column of a picture. */
function getColumnAmplitudes(
  peaks: Peaks | null,
  { startMediaMs, pictureDurationMs }: ReturnType<typeof getPictureMediaRange>,
  columnCount: number,
): Float32Array {
  const amplitudes = new Float32Array(columnCount);
  if (!peaks || peaks.bucketMs <= 0) return amplitudes;
  const columnDurationMs = pictureDurationMs / columnCount;
  for (let bucket = 0; bucket < peaks.max.length; bucket++) {
    const bucketStartMediaMs = peaks.fromMediaMs + bucket * peaks.bucketMs;
    const firstColumn = Math.floor((bucketStartMediaMs - startMediaMs) / columnDurationMs);
    const lastColumn = Math.ceil((bucketStartMediaMs + peaks.bucketMs - startMediaMs) / columnDurationMs) - 1;
    const amplitude = Math.max(-peaks.min[bucket]!, peaks.max[bucket]!);
    for (let column = Math.max(0, firstColumn); column <= Math.min(columnCount - 1, lastColumn); column++) {
      if (amplitude > amplitudes[column]!) amplitudes[column] = amplitude;
    }
  }
  return amplitudes;
}

/** Each column replaced by the highest or lowest of the columns up to `radius` beside it. */
function pickAmongNeighbours(
  waveformShape: Float32Array,
  radius: number,
  pick: (...levels: number[]) => number,
): Float32Array {
  return waveformShape.map((_level, column) =>
    pick(...waveformShape.subarray(Math.max(0, column - radius), column + radius + 1)),
  );
}
