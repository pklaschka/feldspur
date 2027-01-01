/**
 * The envelope of a sound track as the main process gives it (`envelopes`), and its reduction to the shape of a
 * small drawing.
 */
import { SECOND_DURATION_MS } from "@feldspur/core/time";

/** How loud a recording is over its length. */
export interface Envelope {
  /** Values per second. */
  rate: number;
  /** Loudness, 0 (silent) to 250, on a logarithmic scale. */
  loudnessValues: Uint8Array;
}

/** A part of a recording, to be drawn in so many columns. */
export interface EnvelopePart {
  /** Where the part begins, in ms from the start of the file. */
  fromMediaMs: number;
  /** Where the part ends, in ms from the start of the file. */
  toMediaMs: number;
  columnCount: number;
}

/** The highest value of an envelope. */
export const MAX_LOUDNESS = 250;

/** One step of an envelope's values is so many decibels (`packEnvelope`). */
export const LOUDNESS_STEP_DB = 0.4;

/**
 * The loudest spot of a drawn part reaches the full height, unless it is quieter than this value (−50 dB): what is
 * nearly silent stays low instead of looking like sound.
 */
const QUIETEST_FULL_HEIGHT_LOUDNESS = 125;

/**
 * The height of a column follows the amplitude raised to this: a bang stands out, and speech 20 dB below it still
 * reaches a third of its height.
 */
const COLUMN_HEIGHT_EXPONENT = 0.5;

/** An amplitude ten times as high is this many decibels more. */
const DECIBELS_PER_TENFOLD_AMPLITUDE = 20;

/** The middle of a value lies this far behind its start, counted in values. */
const VALUE_MIDDLE_OFFSET = 0.5;

/**
 * Reduces an envelope to the shape of a drawing at most `maxPixelWidth` pixels wide: one number per vertical pixel
 * line, the loudest value of its stretch as a fraction of the highest possible loudness (0 … 1). The loudest and not
 * the mean, so that a short loud spot in a long quiet recording stays visible.
 */
export function getEnvelopeShape(loudnessValues: Uint8Array, maxPixelWidth: number): number[] {
  const pixelWidth = Math.min(loudnessValues.length, maxPixelWidth);
  return Array.from({ length: pixelWidth }, (_, xPx) => {
    const startIndex = Math.floor((xPx * loudnessValues.length) / pixelWidth);
    const endIndex = Math.max(startIndex + 1, Math.floor(((xPx + 1) * loudnessValues.length) / pixelWidth));
    let loudest = 0;
    for (let valueIndex = startIndex; valueIndex < endIndex; valueIndex++)
      loudest = Math.max(loudest, loudnessValues[valueIndex]!);
    return loudest / MAX_LOUDNESS;
  });
}

/**
 * How loud a part of a recording is, in columns: for a drawing on which loud spots are to be found at a glance. Each
 * column has the loudest value of its stretch, so a short bang stays visible in a recording of hours; where a value is
 * wider than a column, the curve runs straight from the middle of one value to the next.
 *
 * @param envelopePart May reach beyond the recording.
 * @returns The height of every column, 0 … 1, relative to the loudest one; `null` where the recording does not run.
 */
export function getEnvelopePartShape({ rate, loudnessValues }: Envelope, envelopePart: EnvelopePart) {
  const { fromMediaMs, toMediaMs, columnCount } = envelopePart;
  // Positions counted in values from the start of the recording, with fractions.
  const fromValuePosition = (fromMediaMs / SECOND_DURATION_MS) * rate;
  const valuesPerColumn = (((toMediaMs - fromMediaMs) / SECOND_DURATION_MS) * rate) / columnCount;
  const columnLoudness = Array.from({ length: columnCount }, (_, column) => {
    const startValuePosition = fromValuePosition + column * valuesPerColumn;
    const middleValuePosition = startValuePosition + valuesPerColumn / 2;
    if (middleValuePosition < 0 || middleValuePosition > loudnessValues.length) return null;
    return valuesPerColumn < 1
      ? getInterpolatedLoudness(loudnessValues, middleValuePosition)
      : getLoudestValue(loudnessValues, startValuePosition, startValuePosition + valuesPerColumn);
  });
  const loudest = columnLoudness.reduce<number>(
    (loudestSoFar, loudness) => Math.max(loudestSoFar, loudness ?? 0),
    QUIETEST_FULL_HEIGHT_LOUDNESS,
  );
  return columnLoudness.map((loudness) =>
    loudness === null
      ? null
      : 10 ** (((loudness - loudest) * LOUDNESS_STEP_DB * COLUMN_HEIGHT_EXPONENT) / DECIBELS_PER_TENFOLD_AMPLITUDE),
  );
}

/** The value of an envelope at a point of its recording; 0 without an envelope and outside the recording. */
export function getLoudnessValueAt(envelope: Envelope | null, atMediaMs: number): number {
  return envelope?.loudnessValues[Math.floor((atMediaMs / SECOND_DURATION_MS) * envelope.rate)] ?? 0;
}

/** The loudest of the values a stretch touches; its start and end are positions counted in values, with fractions. */
function getLoudestValue(loudnessValues: Uint8Array, startValuePosition: number, endValuePosition: number): number {
  let loudest = 0;
  const endIndex = Math.min(
    loudnessValues.length,
    Math.max(Math.floor(startValuePosition) + 1, Math.floor(endValuePosition)),
  );
  for (let valueIndex = Math.max(0, Math.floor(startValuePosition)); valueIndex < endIndex; valueIndex++)
    loudest = Math.max(loudest, loudnessValues[valueIndex]!);
  return loudest;
}

/** Between the middles of the two values next to a point, on the straight line from one to the other. */
function getInterpolatedLoudness(loudnessValues: Uint8Array, atValuePosition: number): number {
  const lastIndex = loudnessValues.length - 1;
  const positionFromFirstMiddle = Math.min(lastIndex, Math.max(0, atValuePosition - VALUE_MIDDLE_OFFSET));
  const previousIndex = Math.floor(positionFromFirstMiddle);
  const previousLoudness = loudnessValues[previousIndex] ?? 0;
  const nextLoudness = loudnessValues[Math.min(lastIndex, previousIndex + 1)] ?? 0;
  return previousLoudness + (nextLoudness - previousLoudness) * (positionFromFirstMiddle - previousIndex);
}
