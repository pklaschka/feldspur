/**
 * Waveform representation without Node dependencies, so UI and main process use the same
 * scale. The peaks themselves are read by `readPeaks` in @feldspur/media (`packages/media/src/waveform.ts`),
 * the main process passes them on via IPC (`apps/desktop/src/main/ipc/review.ts`).
 *
 * Drawn in the UI under “Mitschreiben” (transcribe) and in fine alignment
 * (`apps/desktop/src/renderer/Waveform.tsx`, `FineAlign.tsx`).
 */

/** Peaks of a section: per bin smallest and largest sample and RMS (samples −1 … 1). */
export interface Peaks {
  /** Start of the section in ms from the start of the file. */
  fromMs: number;
  /** End of the section (as requested; beyond the end of the file the bins are empty). */
  toMs: number;
  /** Width of a bin in ms. */
  bucketMs: number;
  min: Float32Array;
  max: Float32Array;
  rms: Float32Array;
}

/** Height of the peaks: “linear” = as measured, “log” = in dB, so quiet parts stay visible. */
export type WaveformScale = "linear" | "log";

/** Lower bound of the logarithmic scale: quieter than this counts as silence. */
export const WAVEFORM_FLOOR_DB = -60;

/**
 * Map the magnitude of a sample (0 … 1) to the display height 0 … 1. Logarithmic shows quiet
 * speech clearly instead of letting it vanish next to a loud clap.
 */
export function peakLevel(v: number, scale: WaveformScale, floorDb = WAVEFORM_FLOOR_DB): number {
  const a = Math.min(1, Math.abs(v));
  if (scale === "linear") return a;
  if (a <= 0) return 0;
  const db = 20 * Math.log10(a);
  return db <= floorDb ? 0 : 1 - db / floorDb;
}

/** Combine peaks into fewer bins, e.g. for a coarser view. */
export function mergePeaks(p: Peaks, buckets: number): Peaks {
  const n = p.max.length;
  const out = {
    fromMs: p.fromMs,
    toMs: p.toMs,
    bucketMs: (p.toMs - p.fromMs) / buckets,
    min: new Float32Array(buckets),
    max: new Float32Array(buckets),
    rms: new Float32Array(buckets),
  };
  for (let b = 0; b < buckets; b++) {
    const a = Math.floor((b * n) / buckets);
    const e = Math.max(a + 1, Math.floor(((b + 1) * n) / buckets));
    // Peaks stay peaks (smallest and largest value), the RMS is averaged over the power.
    let lo = 0;
    let hi = 0;
    let sq = 0;
    for (let i = a; i < Math.min(e, n); i++) {
      lo = Math.min(lo, p.min[i]!);
      hi = Math.max(hi, p.max[i]!);
      sq += p.rms[i]! * p.rms[i]!;
    }
    out.min[b] = lo;
    out.max[b] = hi;
    out.rms[b] = Math.sqrt(sq / (e - a));
  }
  return out;
}
