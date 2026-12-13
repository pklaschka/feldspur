/**
 * The envelope of a sound track as the main process gives it (`envelopes`), and its reduction to the columns of a
 * small drawing.
 */

/** How loud a recording is over its length. */
export interface Envelope {
  /** Values per second. */
  rate: number;
  /** Loudness, 0 (silent) to 250, on a logarithmic scale. */
  data: Uint8Array;
}

/** The highest value of an envelope. */
const MAX_LOUDNESS = 250;

/**
 * Reduces an envelope to at most `maxColumns` columns: each column is the loudest value of its stretch, as a fraction
 * of the highest possible loudness (0 … 1). The loudest and not the mean, so that a short loud spot in a long quiet
 * recording stays visible.
 */
export function getEnvelopeColumns(data: Uint8Array, maxColumns: number): number[] {
  const columnCount = Math.min(data.length, maxColumns);
  return Array.from({ length: columnCount }, (_, column) => {
    const from = Math.floor((column * data.length) / columnCount);
    const to = Math.max(from + 1, Math.floor(((column + 1) * data.length) / columnCount));
    let loudest = 0;
    for (let index = from; index < to; index++) loudest = Math.max(loudest, data[index]!);
    return loudest / MAX_LOUDNESS;
  });
}
