/**
 * Fine alignment of two audio tracks at a distinctive point. Researchers set the points roughly
 * (dragging waveforms on top of each other); “Einrasten” (snap) then searches a small window for the position in which
 * both recordings match best. Resolution 2 ms, so much finer than the envelope
 * of the audio analysis (10 ms).
 *
 * Context: “Abgleichen” (sync) step, when setting an anchor (`SyncAnchor`) by hand. The UI
 * (`apps/desktop/src/renderer/FineAlign.tsx`) calls the main process via IPC `alignRefine`
 * (`apps/desktop/src/main/ipc/sync.ts`), which calls `refineAlignment`. Reading happens directly from the original
 * files (`readPeaks`, `packages/media/src/waveform.ts`), not from the stored envelope.
 */
import { readPeaks } from "./waveform.ts";

/** Bin width for snapping. */
export const ALIGN_FRAME_MS = 2;

/** Ergebnis von `bestLag`. */
export interface LagEstimate {
  /** Shift of B in bins: B[i + lag] matches A[i]. */
  lag: number;
  /** Match at the best position (normalized correlation, 0 … 1). */
  score: number;
  /** Best position divided by the second best that lies at least 50 ms away; 99 = no second one. */
  distinctness: number;
}

/** Level in dB, silence clipped at −80 dB. */
function toDb(rms: Float32Array): Float32Array {
  const out = new Float32Array(rms.length);
  for (let i = 0; i < rms.length; i++) out[i] = rms[i]! > 1e-4 ? 20 * Math.log10(rms[i]!) : -80;
  return out;
}

/**
 * Feature for the comparison: rise of the level over 10 ms (syllable onsets, claps, doors) plus
 * a small share of the level itself. Rises hardly depend on how loud a microphone
 * is set or how far away it was; that makes recordings from different devices comparable.
 */
function feature(db: Float32Array, step = 5): Float32Array {
  const out = new Float32Array(db.length);
  for (let i = 0; i < db.length; i++) {
    const rise = i >= step ? Math.max(0, db[i]! - db[i - step]!) : 0;
    out[i] = rise + 0.1 * (db[i]! + 80);
  }
  return out;
}

/**
 * Search for the best shift of b relative to a, with normalized cross-correlation per shift.
 * b must be maxLag bins longer than a on both sides; lag = 0 means: b[i + maxLag] ≙ a[i].
 */
export function bestLag(aDb: Float32Array, bDb: Float32Array, maxLag: number): LagEstimate | null {
  const fa = feature(aDb);
  const fb = feature(bDb);
  const n = fa.length;
  if (n < 10 || fb.length < n + 2 * maxLag) return null;
  let meanA = 0;
  for (const v of fa) meanA += v;
  meanA /= n;
  let normA = 0;
  const za = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    za[i] = fa[i]! - meanA;
    normA += za[i]! * za[i]!;
  }
  normA = Math.sqrt(normA);
  if (normA === 0) return null;

  // Running sums for mean and length of each b section.
  const pre = new Float64Array(fb.length + 1);
  const pre2 = new Float64Array(fb.length + 1);
  for (let i = 0; i < fb.length; i++) {
    pre[i + 1] = pre[i]! + fb[i]!;
    pre2[i + 1] = pre2[i]! + fb[i]! * fb[i]!;
  }
  const scores = new Float64Array(2 * maxLag + 1);
  for (let l = -maxLag; l <= maxLag; l++) {
    const off = l + maxLag;
    const sum = pre[off + n]! - pre[off]!;
    const sum2 = pre2[off + n]! - pre2[off]!;
    const varB = sum2 - (sum * sum) / n;
    if (varB <= 0) continue;
    let dot = 0;
    for (let i = 0; i < n; i++) dot += za[i]! * fb[off + i]!;
    // za has zero mean, so the mean of b drops out of the dot product.
    scores[off] = dot / (normA * Math.sqrt(varB));
  }
  let best = 0;
  for (let k = 1; k < scores.length; k++) if (scores[k]! > scores[best]!) best = k;
  // Zweitbeste Lage mindestens 50 ms entfernt.
  const guard = Math.round(50 / ALIGN_FRAME_MS);
  let second = 0;
  for (let k = 0; k < scores.length; k++) if (Math.abs(k - best) > guard && scores[k]! > second) second = scores[k]!;
  const score = Math.max(0, scores[best]!);
  return {
    lag: best - maxLag,
    score: Math.round(score * 1000) / 1000,
    distinctness: second > 0 ? Math.round((score / second) * 100) / 100 : 99,
  };
}

/** Two roughly set points (ms from the start of the file) in the original files A and B. */
export interface RefineInput {
  aPath: string;
  aAtMs: number;
  bPath: string;
  bAtMs: number;
  /** So weit um bAtMs suchen (ms, Standard 1500). */
  searchMs?: number;
  /** This much around the point in A is compared (per side, in ms, default 4000). */
  windowMs?: number;
}

/**
 * Search for the point in B that best matches the point in A. null if there is nothing comparable.
 * A stays where it is; the result is the shifted point in B (ms from the start of the file) with quality as in
 * `LagEstimate`.
 */
export async function refineAlignment(
  input: RefineInput,
): Promise<{ bAtMs: number; score: number; distinctness: number } | null> {
  const f = (ms: number) => Math.floor(ms / ALIGN_FRAME_MS) * ALIGN_FRAME_MS;
  // Close to the start of the file (clap right after switching on): shorten search and window towards the front.
  const search = f(Math.min(input.searchMs ?? 1500, Math.max(0, input.bAtMs)));
  const win = input.windowMs ?? 4000;
  const lead = f(Math.max(0, Math.min(win, input.aAtMs, input.bAtMs - search)));
  const aFrom = input.aAtMs - lead;
  const aTo = input.aAtMs + win;
  const bFrom = input.bAtMs - lead - search;
  const aBuckets = Math.round((aTo - aFrom) / ALIGN_FRAME_MS);
  const bSpan = aTo - aFrom + 2 * search;
  const [a, b] = await Promise.all([
    readPeaks(input.aPath, aFrom, aTo, aBuckets),
    readPeaks(input.bPath, bFrom, bFrom + bSpan, Math.round(bSpan / ALIGN_FRAME_MS)),
  ]);
  const est = bestLag(toDb(a.rms), toDb(b.rms), Math.round(search / ALIGN_FRAME_MS));
  if (!est) return null;
  return {
    bAtMs: Math.round(input.bAtMs + est.lag * ALIGN_FRAME_MS),
    score: est.score,
    distinctness: est.distinctness,
  };
}
