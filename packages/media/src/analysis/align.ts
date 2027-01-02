/**
 * Fine alignment of two audio tracks at a distinctive point. Researchers set the points roughly
 * (dragging waveforms on top of each other); “Einrasten” (snap) then searches a small window for the position in which
 * both recordings match best. Resolution 2 ms, so much finer than the envelope
 * of the audio analysis (10 ms).
 *
 * Context: room “Zeitachse” (time axis), when setting an anchor (`SyncAnchor`) by hand. The UI
 * (`apps/desktop/src/renderer/rooms/timeline/tasks/deviceClocks/anchorRefinement/AnchorRefinementFlow.tsx`) calls the main process via IPC
 * `findAutomaticAlignment` (`apps/desktop/src/main/ipc/sync.ts`), which calls `refineAlignment`. Reading happens
 * directly from the original files (`readPeaks`, `packages/media/src/analysis/waveform.ts`), not from the stored envelope.
 */
import { roundToDecimals } from "@feldspur/core/round";
import { toMilliseconds } from "@feldspur/core/time";
import { readPeaks } from "./waveform.ts";

/** Result of `findBestLag`. */
export interface LagEstimate {
  /** Shift of B in bins: B[i + lag] matches A[i]. */
  lag: number;
  /** Match at the best position (normalized correlation, 0 … 1). */
  score: number;
  /** Best position divided by the second best that is at least 50 ms away; 99 = no second one. */
  distinctness: number;
}

/** Two roughly set points (ms from the start of the file) in the original files A and B. */
export interface RefineInput {
  aPath: string;
  positionInAMediaMs: number;
  bPath: string;
  positionInBMediaMs: number;
  /** How far around `positionInBMediaMs` to search (ms, default 1500). */
  searchDurationMs?: number;
  /** This much around the point in A is compared (per side, in ms, default 4000). */
  windowMs?: number;
}

/** Bin width for snapping. */
export const ALIGN_FRAME_MS = toMilliseconds({ milliseconds: 2 });

/**
 * Search for the point in B that best matches the point in A. null if there is nothing comparable.
 * A stays where it is; the result is the shifted point in B (ms from the start of the file) with quality as in
 * `LagEstimate`.
 */
export async function refineAlignment(
  input: RefineInput,
): Promise<{ positionInBMediaMs: number; score: number; distinctness: number } | null> {
  const toFrameGrid = (mediaMs: number) => Math.floor(mediaMs / ALIGN_FRAME_MS) * ALIGN_FRAME_MS;
  // Close to the start of the file (a sharp sound right after switching on), shorten the search and the window before it.
  const search = toFrameGrid(Math.min(input.searchDurationMs ?? 1500, Math.max(0, input.positionInBMediaMs)));
  const window = input.windowMs ?? 4000;
  const lead = toFrameGrid(Math.max(0, Math.min(window, input.positionInAMediaMs, input.positionInBMediaMs - search)));
  const aFrom = input.positionInAMediaMs - lead;
  const aTo = input.positionInAMediaMs + window;
  const bFrom = input.positionInBMediaMs - lead - search;
  const aBuckets = Math.round((aTo - aFrom) / ALIGN_FRAME_MS);
  const bDurationMs = aTo - aFrom + 2 * search;
  const [peaksA, peaksB] = await Promise.all([
    readPeaks(input.aPath, aFrom, aTo, aBuckets),
    readPeaks(input.bPath, bFrom, bFrom + bDurationMs, Math.round(bDurationMs / ALIGN_FRAME_MS)),
  ]);
  const lagEstimate = findBestLag(toDb(peaksA.rms), toDb(peaksB.rms), Math.round(search / ALIGN_FRAME_MS));
  if (!lagEstimate) return null;
  return {
    positionInBMediaMs: Math.round(input.positionInBMediaMs + lagEstimate.lag * ALIGN_FRAME_MS),
    score: lagEstimate.score,
    distinctness: lagEstimate.distinctness,
  };
}

/**
 * Search for the best shift of b relative to a, with normalized cross-correlation per shift.
 * b must be maxLag bins longer than a on both sides; lag = 0 means: b[i + maxLag] ≙ a[i].
 */
export function findBestLag(dbA: Float32Array, dbB: Float32Array, maxLag: number): LagEstimate | null {
  const featuresA = toFeature(dbA);
  const featuresB = toFeature(dbB);
  const size = featuresA.length;
  if (size < 10 || featuresB.length < size + 2 * maxLag) return null;
  let meanA = 0;
  for (const value of featuresA) meanA += value;
  meanA /= size;
  let normA = 0;
  const centeredA = new Float32Array(size);
  for (let index = 0; index < size; index++) {
    centeredA[index] = featuresA[index]! - meanA;
    normA += centeredA[index]! * centeredA[index]!;
  }
  normA = Math.sqrt(normA);
  if (normA === 0) return null;

  // Running sums for mean and length of each b section.
  const prefixSum = new Float64Array(featuresB.length + 1);
  const prefixSumOfSquares = new Float64Array(featuresB.length + 1);
  for (let index = 0; index < featuresB.length; index++) {
    prefixSum[index + 1] = prefixSum[index]! + featuresB[index]!;
    prefixSumOfSquares[index + 1] = prefixSumOfSquares[index]! + featuresB[index]! * featuresB[index]!;
  }
  const scores = new Float64Array(2 * maxLag + 1);
  for (let lag = -maxLag; lag <= maxLag; lag++) {
    const scoreIndex = lag + maxLag;
    const sum = prefixSum[scoreIndex + size]! - prefixSum[scoreIndex]!;
    const sumOfSquares = prefixSumOfSquares[scoreIndex + size]! - prefixSumOfSquares[scoreIndex]!;
    const varB = sumOfSquares - (sum * sum) / size;
    if (varB <= 0) continue;
    let dot = 0;
    for (let index = 0; index < size; index++) dot += centeredA[index]! * featuresB[scoreIndex + index]!;
    // za has zero mean, so the mean of b drops out of the dot product.
    scores[scoreIndex] = dot / (normA * Math.sqrt(varB));
  }
  let bestIndex = 0;
  for (let index = 1; index < scores.length; index++) if (scores[index]! > scores[bestIndex]!) bestIndex = index;
  // Second-best lag at least 50 ms away.
  const guard = Math.round(50 / ALIGN_FRAME_MS);
  let secondScore = 0;
  for (let index = 0; index < scores.length; index++)
    if (Math.abs(index - bestIndex) > guard && scores[index]! > secondScore) secondScore = scores[index]!;
  const score = Math.max(0, scores[bestIndex]!);
  return {
    lag: bestIndex - maxLag,
    score: roundToDecimals(score, 3),
    distinctness: secondScore > 0 ? roundToDecimals(score / secondScore, 2) : 99,
  };
}

/** Level in dB, silence clipped at −80 dB. */
function toDb(rms: Float32Array): Float32Array {
  const out = new Float32Array(rms.length);
  for (let index = 0; index < rms.length; index++) out[index] = rms[index]! > 1e-4 ? 20 * Math.log10(rms[index]!) : -80;
  return out;
}

/**
 * Feature for the comparison: rise of the level over 10 ms (syllable onsets, claps, doors) plus
 * a small share of the level itself. Rises hardly depend on how loud a microphone
 * is set or how far away it was; that makes recordings from different devices comparable.
 */
function toFeature(db: Float32Array, step = 5): Float32Array {
  const out = new Float32Array(db.length);
  for (let index = 0; index < db.length; index++) {
    const rise = index >= step ? Math.max(0, db[index]! - db[index - step]!) : 0;
    out[index] = rise + 0.1 * (db[index]! + 80);
  }
  return out;
}
