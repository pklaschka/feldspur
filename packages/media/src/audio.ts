/**
 * Audio analysis: loudness envelope, silence/idle gaps, loud passages and
 * offset between two recordings via cross-correlation.
 *
 * Everything works on an envelope with 100 values per second (10 ms). An
 * 8-hour field day is thus just under 3 million values, which fits comfortably in memory
 * and in the project file. FFmpeg decodes as a stream, the raw data is never
 * loaded completely.
 *
 * Context: computing core for the “Abgleichen” (sync) step and for the volume in the montage video. Except for
 * `computeEnvelope` (starts ffmpeg) everything is pure. Called by `packages/media/src/analyze.ts` (envelope and idle
 * gaps per source, stored in the project file), `packages/media/src/sync.ts` (offset and claps for anchor suggestions)
 * and `packages/media/src/montage-video.ts` (filter chain of the volume). The core computes the episodes
 * from the idle gaps (`packages/core/src/episodes.ts`).
 */
import { roundToDecimals } from "@feldspur/core/round";
import { COMPRESSOR, toGain, LIMIT_DB, type AppliedVolume } from "@feldspur/core";
import { runTool, STALL_MS } from "./process.ts";
import { createBugError } from "@feldspur/core/errors";
import { toMilliseconds } from "@feldspur/core/time";

/** Values per second in the envelope. */
export const ENVELOPE_RATE = 100;
/** Sample rate in Hz at which ffmpeg decodes for the envelope. */
const DECODE_RATE = 8000;
const SAMPLES_PER_FRAME = DECODE_RATE / ENVELOPE_RATE;
/** Lower bound in dB, so digital silence does not yield −∞. */
export const DB_FLOOR = -100;

/** Loudness envelope of a recording from the start of the file. */
export interface Envelope {
  /** Values per second (usually: ENVELOPE_RATE). */
  rate: number;
  /** RMS-Pegel je 10 ms in dBFS (DB_FLOOR … 0). */
  db: Float32Array;
}

/** Compute the envelope of an audio or video file (first audio track, mixed to mono). */
export async function computeEnvelope(path: string, options: { abortSignal?: AbortSignal } = {}): Promise<Envelope> {
  const out: number[] = [];
  let carry: Buffer = Buffer.alloc(0);
  let sumOfSquares = 0;
  let samplesInFrame = 0;
  await runTool(
    "ffmpeg",
    [
      "-v",
      "error",
      "-nostdin",
      "-i",
      path,
      "-map",
      "0:a:0",
      "-vn",
      "-ac",
      "1",
      "-ar",
      String(DECODE_RATE),
      "-f",
      "f32le",
      "-",
    ],
    {
      abortSignal: options.abortSignal,
      // Decodes continuously; if the output stalls for this long, ffmpeg is hanging (e.g. on a sleeping network drive).
      idleTimeoutMs: STALL_MS,
      onStdout: (chunk) => {
        const buffer: Buffer = carry.length ? Buffer.concat([carry, chunk]) : chunk;
        const whole = buffer.length - (buffer.length % 4);
        for (let byteOffset = 0; byteOffset < whole; byteOffset += 4) {
          const sample = buffer.readFloatLE(byteOffset);
          sumOfSquares += sample * sample;
          if (++samplesInFrame === SAMPLES_PER_FRAME) {
            out.push(toDb(Math.sqrt(sumOfSquares / samplesInFrame)));
            sumOfSquares = 0;
            samplesInFrame = 0;
          }
        }
        carry = buffer.subarray(whole);
      },
    },
  );
  if (samplesInFrame > 0) out.push(toDb(Math.sqrt(sumOfSquares / samplesInFrame)));
  return { rate: ENVELOPE_RATE, db: Float32Array.from(out) };
}

/** Store the envelope compactly: 1 byte per value, 0.4 dB resolution. */
export function packEnvelope(envelope: Envelope): Uint8Array<ArrayBuffer> {
  const out = new Uint8Array(envelope.db.length);
  for (let index = 0; index < envelope.db.length; index++)
    out[index] = Math.round(((envelope.db[index]! - DB_FLOOR) / -DB_FLOOR) * 250);
  return out;
}

/** Counterpart of `packEnvelope`: stored bytes (from `AudioAnalysis.envelope`) back into dBFS. */
export function unpackEnvelope(bytes: Uint8Array, rate = ENVELOPE_RATE): Envelope {
  const db = new Float32Array(bytes.length);
  for (let index = 0; index < bytes.length; index++) db[index] = (bytes[index]! / 250) * -DB_FLOOR + DB_FLOOR;
  return { rate, db };
}

/** How many different loudness values a stored envelope can hold (0 … 250, see `packEnvelope`). */
const PACKED_LEVEL_COUNT = 251;

/**
 * The loudness below which the given fraction of an envelope lies, at the resolution in which envelopes are stored
 * (0.4 dB). It counts instead of sorting: an envelope of eight hours has almost 3 million values, and the preview asks
 * for each recording every time it is built, in the main process.
 */
export function getStoredPercentile(envelope: Envelope, fraction: number): number {
  const packedLevels = packEnvelope(envelope);
  const countByLevel = new Uint32Array(PACKED_LEVEL_COUNT);
  for (const level of packedLevels) countByLevel[level]!++;
  const wantedIndex = Math.min(packedLevels.length - 1, Math.floor(fraction * packedLevels.length));
  let valuesUpToLevel = 0;
  const wantedLevel = countByLevel.findIndex((count) => (valuesUpToLevel += count) > wantedIndex);
  return unpackEnvelope(Uint8Array.of(wantedLevel)).db[0]!;
}

// ── Idle gaps and loud passages ──────────────────────────────────────────

/** Range within a file, in ms from the start of the file (not time of day). */
export interface MediaRange {
  startMediaMs: number;
  endMediaMs: number;
}

export interface LoudEvent {
  /** Loudest point of the event, in ms from the start of the file. */
  atMediaMs: number;
  /** How far above the noise floor, in dB. */
  aboveFloorDb: number;
}

export interface IdleAnalysis {
  /** Grundrauschen (10. Perzentil), in dBFS. */
  noiseFloorDb: number;
  /** Silent ranges from the minimum length, in ms from the start of the file. */
  idle: MediaRange[];
  /** Short loud passages within the silence (watchdog): voices, claps, doors. */
  loudInIdle: LoudEvent[];
}

export interface IdleOptions {
  /** Silence only counts as an idle gap from this length on. Concept: 5 minutes. */
  minIdleMs?: number;
  /** Threshold above the noise floor below which it counts as silent. */
  silenceMarginDb?: number;
  /** From this much above the noise floor a point in an idle gap counts as loud. */
  loudMarginDb?: number;
  /** Window size for deciding “something happens here”. */
  windowMs?: number;
  /** This much non-silence must be in a window for it to count as active. */
  minActiveMs?: number;
}

/**
 * Find idle gaps. The recording is split into windows (5 s); a window is
 * active if something lies above the noise floor for at least 1 s in it.
 * Idle gaps are long runs of inactive windows. Short sounds in them
 * (claps, doors, a word) do not interrupt the idle gap, but are reported as
 * loud passages, so nothing is cut out unnoticed.
 */
export function detectIdle(envelope: Envelope, options: IdleOptions = {}): IdleAnalysis {
  const minIdle = options.minIdleMs ?? toMilliseconds({ minutes: 5 });
  const silenceMargin = options.silenceMarginDb ?? 10;
  const loudMargin = options.loudMarginDb ?? 20;
  const frameMs = 1000 / envelope.rate;
  const window = Math.max(1, Math.round((options.windowMs ?? 5_000) / frameMs));
  const minActive = Math.max(1, Math.round((options.minActiveMs ?? 1_000) / frameMs));
  const floor = getPercentile(envelope.db, 0.1);

  const windows = Math.ceil(envelope.db.length / window);
  const active = new Uint8Array(windows);
  for (let windowIndex = 0; windowIndex < windows; windowIndex++) {
    let loud = 0;
    for (let frame = windowIndex * window; frame < Math.min(envelope.db.length, (windowIndex + 1) * window); frame++)
      if (envelope.db[frame]! >= floor + silenceMargin) loud++;
    active[windowIndex] = loud >= minActive ? 1 : 0;
  }

  const idle: MediaRange[] = [];
  let start = -1;
  for (let windowIndex = 0; windowIndex <= windows; windowIndex++) {
    const quiet = windowIndex < windows && !active[windowIndex];
    if (quiet && start < 0) start = windowIndex;
    if (!quiet && start >= 0) {
      const startMediaMs = Math.round(start * window * frameMs);
      const endMediaMs = Math.round(Math.min(windowIndex * window, envelope.db.length) * frameMs);
      if (endMediaMs - startMediaMs >= minIdle) idle.push({ startMediaMs, endMediaMs });
      start = -1;
    }
  }

  const loudInIdle: LoudEvent[] = [];
  for (const interval of idle) {
    const startFrame = Math.round(interval.startMediaMs / frameMs);
    const endFrame = Math.min(envelope.db.length, Math.round(interval.endMediaMs / frameMs));
    let frame = startFrame;
    while (frame < endFrame) {
      if (envelope.db[frame]! >= floor + loudMargin) {
        let peak = frame;
        let eventFrame = frame;
        while (eventFrame < endFrame && envelope.db[eventFrame]! >= floor + loudMargin) {
          if (envelope.db[eventFrame]! > envelope.db[peak]!) peak = eventFrame;
          eventFrame++;
        }
        loudInIdle.push({
          atMediaMs: Math.round(peak * frameMs),
          aboveFloorDb: Math.round(envelope.db[peak]! - floor),
        });
        frame = eventFrame + Math.round(1000 / frameMs); // events at least 1 s apart
      } else frame++;
    }
  }
  return { noiseFloorDb: roundToDecimals(floor, 1), idle, loudInIdle };
}

// ── Versatz per Kreuzkorrelation ─────────────────────────────────────────

/**
 * Onset strength: how strongly the level rises compared with shortly before.
 * Claps, syllable onsets and doors give sharp peaks; steady
 * noise and different microphone levels drop out.
 */
export function getOnsetStrength(envelope: Envelope): Float32Array {
  const out = new Float32Array(envelope.db.length);
  // Rises below ONSET_GATE_DB are noise and would bury the peaks in long, quiet recordings.
  for (let index = 1; index < envelope.db.length; index++)
    out[index] = Math.max(0, envelope.db[index]! - envelope.db[index - 1]! - ONSET_GATE_DB);
  // Zero mean and normalized, so the correlation lies between −1 and 1.
  let mean = 0;
  for (const value of out) mean += value;
  mean /= out.length || 1;
  let sumOfSquares = 0;
  for (let index = 0; index < out.length; index++) {
    out[index] = out[index]! - mean;
    sumOfSquares += out[index]! * out[index]!;
  }
  const norm = Math.sqrt(sumOfSquares) || 1;
  for (let index = 0; index < out.length; index++) out[index] = out[index]! / norm;
  return out;
}

/** Minimum rise from one envelope value to the next (dB) from which `getOnsetStrength` counts it. */
const ONSET_GATE_DB = 4;

export interface OffsetEstimate {
  /** B begins this many ms after A (negative = before A). It holds: B at t ≙ A at t + lagMs. */
  lagMs: number;
  /** Height of the peak, normalized (0 … 1). */
  score: number;
  /** Distance of the peak to the second highest point (≥ 1; unambiguous from about 1.5). */
  distinctness: number;
}

export interface OffsetOptions {
  /** Expected offset, if known (e.g. from metadata). */
  expectedLagMs?: number;
  /** Search only ± this far around the expected offset. */
  searchDurationMs?: number;
}

/**
 * Estimate the offset between two recordings of the same event via the
 * onset strengths of their envelopes. Precision about 10 ms (one envelope step),
 * somewhat better with parabolic interpolation.
 */
export function estimateOffset(
  envelopeA: Envelope,
  envelopeB: Envelope,
  options: OffsetOptions = {},
): OffsetEstimate | null {
  if (envelopeA.rate !== envelopeB.rate) throw createBugError("media/audio", "envelopes with different rates");
  const frameMs = 1000 / envelopeA.rate;
  let offsetFrames = 0;
  let dbA = envelopeA.db;
  // With a known offset only look at the matching section of A: saves time for long recordings.
  if (options.expectedLagMs !== undefined && options.searchDurationMs !== undefined) {
    const from = Math.max(0, Math.floor((options.expectedLagMs - options.searchDurationMs) / frameMs));
    const to = Math.min(
      envelopeA.db.length,
      Math.ceil((options.expectedLagMs + options.searchDurationMs) / frameMs) + envelopeB.db.length,
    );
    if (to - from < 2) return null;
    dbA = envelopeA.db.subarray(from, to);
    offsetFrames = from;
  }
  const onsetsA = getOnsetStrength({ rate: envelopeA.rate, db: dbA });
  const onsetsB = getOnsetStrength(envelopeB);
  if (onsetsA.length < 2 || onsetsB.length < 2) return null;
  const { correlations, zeroIndex } = crossCorrelate(onsetsA, onsetsB);

  let searchFrom = 0;
  let searchTo = correlations.length - 1;
  if (options.expectedLagMs !== undefined && options.searchDurationMs !== undefined) {
    const center = Math.round(options.expectedLagMs / frameMs) - offsetFrames + zeroIndex;
    const searchFrames = Math.round(options.searchDurationMs / frameMs);
    searchFrom = Math.max(0, center - searchFrames);
    searchTo = Math.min(correlations.length - 1, center + searchFrames);
  }
  let best = searchFrom;
  for (let index = searchFrom; index <= searchTo; index++) if (correlations[index]! > correlations[best]!) best = index;
  // Second highest peak outside ±1 s around the best one.
  const guard = Math.round(1000 / frameMs);
  let second = 0;
  for (let index = searchFrom; index <= searchTo; index++)
    if (Math.abs(index - best) > guard && correlations[index]! > second) second = correlations[index]!;

  // Parabola through the neighbours for fractions of a step.
  let frac = 0;
  if (best > 0 && best < correlations.length - 1) {
    const before = correlations[best - 1]!;
    const peak = correlations[best]!;
    const after = correlations[best + 1]!;
    const curvature = before - 2 * peak + after;
    if (curvature < 0) frac = (0.5 * (before - after)) / curvature;
  }
  const lagFrames = best - zeroIndex + offsetFrames + frac;
  const score = Math.max(0, correlations[best]!);
  return {
    lagMs: Math.round(lagFrames * frameMs),
    score: roundToDecimals(score, 3),
    distinctness: second > 0 ? roundToDecimals(score / second, 2) : 99,
  };
}

// ── Sync-Signale (Klatschen, Klappe) ─────────────────────────────────────

export interface Transient {
  /** Peak, in ms from the start of the file. */
  atMediaMs: number;
  /** Anstieg in dB innerhalb von 20 ms. */
  riseDb: number;
  /** Level of the peak in dBFS. */
  peakDb: number;
}

/**
 * Find sharp, short sounds: fast rise, high peak, fast
 * decay. Claps and clapperboards look like that, speech usually does not,
 * because it rises more slowly and lasts.
 */
export function detectTransients(
  envelope: Envelope,
  options: { minRiseDb?: number; minAboveFloorDb?: number; minDecayDb?: number } = {},
): Transient[] {
  const minRise = options.minRiseDb ?? 15;
  const minAbove = options.minAboveFloorDb ?? 35;
  const minDecay = options.minDecayDb ?? 10;
  const frameMs = 1000 / envelope.rate;
  const floor = getPercentile(envelope.db, 0.1);
  const decayFrames = Math.max(1, Math.round(150 / frameMs));
  const out: Transient[] = [];
  for (let frame = 2; frame < envelope.db.length - 1; frame++) {
    const peak = envelope.db[frame]!;
    if (peak < envelope.db[frame - 1]! || peak < envelope.db[frame + 1]!) continue;
    const rise = peak - Math.min(envelope.db[frame - 1]!, envelope.db[frame - 2]!);
    if (rise < minRise || peak < floor + minAbove) continue;
    let minAfter = peak;
    for (let decayFrame = frame + 1; decayFrame <= Math.min(envelope.db.length - 1, frame + decayFrames); decayFrame++)
      minAfter = Math.min(minAfter, envelope.db[decayFrame]!);
    if (peak - minAfter < minDecay) continue;
    // At most one hit per 300 ms.
    const last = out.at(-1);
    if (last && frame * frameMs - last.atMediaMs < 300) continue;
    out.push({ atMediaMs: Math.round(frame * frameMs), riseDb: Math.round(rise), peakDb: Math.round(peak) });
  }
  return out;
}

// ── Volume ──────────────────────────────────────────────────────────────

/**
 * The matching FFmpeg filter chain, with the same values as when listening in the app (Web Audio):
 * gain, compressor with makeup gain, limiter. Empty if there is nothing to do.
 */
export function getAppliedVolumeFFmpegFilter(appliedVolume: AppliedVolume | null): string {
  if (!appliedVolume) return "";
  const parts = [`volume=${appliedVolume.gainDb.toFixed(1)}dB`];
  if (appliedVolume.isCompressed) {
    const compressor = COMPRESSOR;
    parts.push(
      `acompressor=threshold=${toGain(compressor.thresholdDb).toFixed(5)}:ratio=${compressor.ratio}:knee=${toGain(compressor.kneeDb).toFixed(3)}` +
        `:attack=${compressor.attackDurationMs}:release=${compressor.releaseDurationMs}:makeup=${toGain(compressor.makeupDb).toFixed(3)}`,
    );
  }
  // level=disabled: otherwise alimiter raises the level itself.
  parts.push(`alimiter=limit=${toGain(LIMIT_DB).toFixed(3)}:level=disabled`);
  return parts.join(",");
}

// ── Helpers ─────────────────────────────────────────────────────────────

function toDb(rms: number): number {
  return rms > 0 ? Math.max(DB_FLOOR, 20 * Math.log10(rms)) : DB_FLOOR;
}

/** As `getStoredPercentile`, but exact, for envelopes just measured; it sorts all values. */
function getPercentile(values: Float32Array, fraction: number): number {
  if (values.length === 0) return DB_FLOOR;
  const sorted = values.toSorted();
  return sorted[Math.min(sorted.length - 1, Math.floor(fraction * sorted.length))]!;
}

/** corr[lag] = Σ a[i + lag] · b[i] for lag = −(b.length−1) … a.length−1. */
function crossCorrelate(
  signalA: Float32Array,
  signalB: Float32Array,
): { correlations: Float64Array; zeroIndex: number } {
  const size = getNextPowerOfTwo(signalA.length + signalB.length);
  const realA = new Float64Array(size);
  const imagA = new Float64Array(size);
  const realB = new Float64Array(size);
  const imagB = new Float64Array(size);
  realA.set(signalA);
  realB.set(signalB);
  applyFft(realA, imagA, false);
  applyFft(realB, imagB, false);
  for (let index = 0; index < size; index++) {
    // A · conj(B)
    const productReal = realA[index]! * realB[index]! + imagA[index]! * imagB[index]!;
    const productImag = imagA[index]! * realB[index]! - realA[index]! * imagB[index]!;
    realA[index] = productReal;
    imagA[index] = productImag;
  }
  applyFft(realA, imagA, true);
  const values = new Float64Array(signalA.length + signalB.length - 1);
  for (let lag = -(signalB.length - 1); lag < signalA.length; lag++)
    values[lag + signalB.length - 1] = realA[(lag + size) % size]!;
  return { correlations: values, zeroIndex: signalB.length - 1 };
}

function getNextPowerOfTwo(minimum: number): number {
  let power = 1;
  while (power < minimum) power <<= 1;
  return power;
}

/** In-place Radix-2-FFT. */
function applyFft(real: Float64Array, imag: Float64Array, inverse: boolean): void {
  const size = real.length;
  for (let i = 1, j = 0; i < size; i++) {
    let bit = size >> 1;
    for (; j & bit; bit >>= 1) j ^= bit;
    j ^= bit;
    if (i < j) {
      [real[i], real[j]] = [real[j]!, real[i]!];
      [imag[i], imag[j]] = [imag[j]!, imag[i]!];
    }
  }
  for (let length = 2; length <= size; length <<= 1) {
    const angle = ((inverse ? 2 : -2) * Math.PI) / length;
    const stepReal = Math.cos(angle);
    const stepImag = Math.sin(angle);
    for (let blockStart = 0; blockStart < size; blockStart += length) {
      let twiddleReal = 1;
      let twiddleImag = 0;
      for (let pairIndex = 0; pairIndex < length / 2; pairIndex++) {
        const upper = blockStart + pairIndex;
        const lower = upper + length / 2;
        const productReal = real[lower]! * twiddleReal - imag[lower]! * twiddleImag;
        const productImag = real[lower]! * twiddleImag + imag[lower]! * twiddleReal;
        real[lower] = real[upper]! - productReal;
        imag[lower] = imag[upper]! - productImag;
        real[upper] = real[upper]! + productReal;
        imag[upper] = imag[upper]! + productImag;
        const nextTwiddleReal = twiddleReal * stepReal - twiddleImag * stepImag;
        twiddleImag = twiddleReal * stepImag + twiddleImag * stepReal;
        twiddleReal = nextTwiddleReal;
      }
    }
  }
  if (inverse) {
    for (let index = 0; index < size; index++) {
      real[index] = real[index]! / size;
      imag[index] = imag[index]! / size;
    }
  }
}
