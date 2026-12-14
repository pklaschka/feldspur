/**
 * The envelope of a sound track as the main process gives it (`envelopes`), and its reduction to the columns of a
 * small drawing.
 */

/** How loud a recording is over its length. */
export interface Envelope {
  /** Values per second. */
  rate: number;
  /** Loudness, 0 (silent) to 250, on a logarithmic scale. */
  loudnessValues: Uint8Array;
}

/** The highest value of an envelope. */
const MAX_LOUDNESS = 250;

/**
 * Reduces an envelope to at most `maxColumns` columns: each column is the loudest value of its stretch, as a fraction
 * of the highest possible loudness (0 … 1). The loudest and not the mean, so that a short loud spot in a long quiet
 * recording stays visible.
 */
export function getEnvelopeColumns(loudnessValues: Uint8Array, maxColumns: number): number[] {
  const columnCount = Math.min(loudnessValues.length, maxColumns);
  return Array.from({ length: columnCount }, (_, column) => {
    const startIndex = Math.floor((column * loudnessValues.length) / columnCount);
    const endIndex = Math.max(startIndex + 1, Math.floor(((column + 1) * loudnessValues.length) / columnCount));
    let loudest = 0;
    for (let index = startIndex; index < endIndex; index++) loudest = Math.max(loudest, loudnessValues[index]!);
    return loudest / MAX_LOUDNESS;
  });
}
