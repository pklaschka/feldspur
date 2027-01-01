/**
 * Waveform representation without Node dependencies, so UI and main process use the same
 * scale. The peaks themselves are read by `readPeaks` in @feldspur/media (`packages/media/src/analysis/waveform.ts`),
 * the main process passes them on via IPC (`apps/desktop/src/main/ipc/review.ts`).
 *
 * Drawn in the UI on the time axis and in fine alignment (`apps/desktop/src/renderer/rooms/timeline/tasks/deviceClocks/anchorRefinement/waveforms/WaveformPicture.tsx`,
 * `AnchorRefinementWaveforms.tsx`).
 */

/** Peaks of a section: per bin smallest and largest sample and RMS (samples −1 … 1). */
export interface Peaks {
  /** Start of the section in ms from the start of the file. */
  fromMediaMs: number;
  /** End of the section (as requested; beyond the end of the file the bins are empty). */
  toMediaMs: number;
  /** Width of a bin in ms. */
  bucketMs: number;
  min: Float32Array;
  max: Float32Array;
  rms: Float32Array;
}

/** Height of the peaks: “linear” = as measured, “log” = in dB, so quiet parts stay visible. */
export type WaveformScale = "linear" | "log";

/**
 * At most this many bins per request for peaks: what `readPeaks` cuts a request down to. Enough for one view of fine
 * alignment with three bins per pixel on a screen 5120 device pixels wide.
 */
export const MAX_PEAK_BUCKETS = 16_384;

/** Lower bound of the logarithmic scale: quieter than this counts as silence. */
export const WAVEFORM_FLOOR_DB = -60;

/**
 * Map the magnitude of a sample (0 … 1) to the display height 0 … 1. Logarithmic shows quiet
 * speech clearly instead of letting it vanish next to a sharp, loud sound.
 */
export function getPeakLevel(sample: number, scale: WaveformScale, floorDb = WAVEFORM_FLOOR_DB): number {
  const amplitude = Math.min(1, Math.abs(sample));
  if (scale === "linear") return amplitude;
  if (amplitude <= 0) return 0;
  const db = 20 * Math.log10(amplitude);
  return db <= floorDb ? 0 : 1 - db / floorDb;
}

/** Combine peaks into fewer bins, e.g. for a coarser view. */
export function mergePeaks(peaks: Peaks, buckets: number): Peaks {
  const peakCount = peaks.max.length;
  const out = {
    fromMediaMs: peaks.fromMediaMs,
    toMediaMs: peaks.toMediaMs,
    bucketMs: (peaks.toMediaMs - peaks.fromMediaMs) / buckets,
    min: new Float32Array(buckets),
    max: new Float32Array(buckets),
    rms: new Float32Array(buckets),
  };
  for (let bucket = 0; bucket < buckets; bucket++) {
    const from = Math.floor((bucket * peakCount) / buckets);
    const until = Math.max(from + 1, Math.floor(((bucket + 1) * peakCount) / buckets));
    // Peaks stay peaks (smallest and largest value), the RMS is averaged over the power.
    let low = 0;
    let high = 0;
    let sumOfSquares = 0;
    for (let index = from; index < Math.min(until, peakCount); index++) {
      low = Math.min(low, peaks.min[index]!);
      high = Math.max(high, peaks.max[index]!);
      sumOfSquares += peaks.rms[index]! * peaks.rms[index]!;
    }
    out.min[bucket] = low;
    out.max[bucket] = high;
    out.rms[bucket] = Math.sqrt(sumOfSquares / (until - from));
  }
  return out;
}
