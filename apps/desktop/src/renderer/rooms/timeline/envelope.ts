/**
 * The envelope of a sound track as the main process gives it (`envelopes`), and its reduction to the shape of a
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
