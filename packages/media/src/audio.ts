/**
 * Audio analysis: loudness envelope, silence/idle gaps, loud passages and
 * offset between two recordings via cross-correlation.
 *
 * Everything works on an envelope with 100 values per second (10 ms). An
 * 8-hour field day is thus just under 3 million values, which fits comfortably in memory
 * and in the project file. FFmpeg decodes as a stream, the raw data is never
 * loaded completely.
 *
 * Context: computing core for the “Abgleichen” (sync) step and for the loudness in the montage video. Except for
 * `computeEnvelope` (starts ffmpeg) everything is pure. Called by `packages/media/src/analyze.ts` (envelope and idle
 * gaps per source, stored in the project file), `packages/media/src/sync.ts` (offset and claps for anchor suggestions)
 * and `packages/media/src/montage-video.ts` (filter chain of the loudness matching). The core computes the episodes
 * from the idle gaps (`packages/core/src/episodes.ts`).
 */
import {
  COMPRESSOR,
  toGain,
  getAppliedGainDb,
  getVolumeSetting,
  isVolumeApplied,
  LIMIT_DB,
  type Source,
} from "@feldspur/core";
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
export async function computeEnvelope(path: string, options: { signal?: AbortSignal } = {}): Promise<Envelope> {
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
      signal: options.signal,
      // Decodes continuously; if the output stalls for this long, ffmpeg is hanging (e.g. on a sleeping network drive).
      idleTimeoutMs: STALL_MS,
      onStdout: (chunk) => {
        const buffer: Buffer = carry.length ? Buffer.concat([carry, chunk]) : chunk;
        const whole = buffer.length - (buffer.length % 4);
        for (let i = 0; i < whole; i += 4) {
          const sample = buffer.readFloatLE(i);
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

function toDb(rms: number): number {
  return rms > 0 ? Math.max(DB_FLOOR, 20 * Math.log10(rms)) : DB_FLOOR;
}

/** Store the envelope compactly: 1 byte per value, 0.4 dB resolution. */
export function packEnvelope(envelope: Envelope): Uint8Array<ArrayBuffer> {
  const out = new Uint8Array(envelope.db.length);
  for (let i = 0; i < envelope.db.length; i++) out[i] = Math.round(((envelope.db[i]! - DB_FLOOR) / -DB_FLOOR) * 250);
  return out;
}

/** Counterpart of `packEnvelope`: stored bytes (from `AudioAnalysis.envelope`) back into dBFS. */
export function unpackEnvelope(bytes: Uint8Array, rate = ENVELOPE_RATE): Envelope {
  const db = new Float32Array(bytes.length);
  for (let i = 0; i < bytes.length; i++) db[i] = (bytes[i]! / 250) * -DB_FLOOR + DB_FLOOR;
  return { rate, db };
}

function getPercentile(values: Float32Array, fraction: number): number {
  if (values.length === 0) return DB_FLOOR;
  const sorted = values.toSorted();
  return sorted[Math.min(sorted.length - 1, Math.floor(fraction * sorted.length))]!;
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
    for (let i = windowIndex * window; i < Math.min(envelope.db.length, (windowIndex + 1) * window); i++)
      if (envelope.db[i]! >= floor + silenceMargin) loud++;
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
    let i = startFrame;
    while (i < endFrame) {
      if (envelope.db[i]! >= floor + loudMargin) {
        let peak = i;
        let j = i;
        while (j < endFrame && envelope.db[j]! >= floor + loudMargin) {
          if (envelope.db[j]! > envelope.db[peak]!) peak = j;
          j++;
        }
        loudInIdle.push({
          atMediaMs: Math.round(peak * frameMs),
          aboveFloorDb: Math.round(envelope.db[peak]! - floor),
        });
        i = j + Math.round(1000 / frameMs); // events at least 1 s apart
      } else i++;
    }
  }
  return { noiseFloorDb: Math.round(floor * 10) / 10, idle, loudInIdle };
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
  for (let i = 1; i < envelope.db.length; i++)
    out[i] = Math.max(0, envelope.db[i]! - envelope.db[i - 1]! - ONSET_GATE_DB);
  // Zero mean and normalized, so the correlation lies between −1 and 1.
  let mean = 0;
  for (const value of out) mean += value;
  mean /= out.length || 1;
  let sumOfSquares = 0;
  for (let i = 0; i < out.length; i++) {
    out[i] = out[i]! - mean;
    sumOfSquares += out[i]! * out[i]!;
  }
  const norm = Math.sqrt(sumOfSquares) || 1;
  for (let i = 0; i < out.length; i++) out[i] = out[i]! / norm;
  return out;
}

/** Minimum rise from one envelope value to the next (dB) from which `getOnsetStrength` counts it. */
const ONSET_GATE_DB = 4;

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
    for (let i = 0; i < size; i += length) {
      let twiddleReal = 1;
      let twiddleImag = 0;
      for (let k = 0; k < length / 2; k++) {
        const upper = i + k;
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
    for (let i = 0; i < size; i++) {
      real[i] = real[i]! / size;
      imag[i] = imag[i]! / size;
    }
  }
}

/** corr[k] = Σ a[i + k] · b[i] for k = −(b.length−1) … a.length−1. */
function crossCorrelate(signalA: Float32Array, signalB: Float32Array): { values: Float64Array; zeroIndex: number } {
  const size = getNextPowerOfTwo(signalA.length + signalB.length);
  const realA = new Float64Array(size);
  const imagA = new Float64Array(size);
  const realB = new Float64Array(size);
  const imagB = new Float64Array(size);
  realA.set(signalA);
  realB.set(signalB);
  applyFft(realA, imagA, false);
  applyFft(realB, imagB, false);
  for (let i = 0; i < size; i++) {
    // A · conj(B)
    const productReal = realA[i]! * realB[i]! + imagA[i]! * imagB[i]!;
    const productImag = imagA[i]! * realB[i]! - realA[i]! * imagB[i]!;
    realA[i] = productReal;
    imagA[i] = productImag;
  }
  applyFft(realA, imagA, true);
  const values = new Float64Array(signalA.length + signalB.length - 1);
  for (let k = -(signalB.length - 1); k < signalA.length; k++)
    values[k + signalB.length - 1] = realA[(k + size) % size]!;
  return { values, zeroIndex: signalB.length - 1 };
}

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
  searchMs?: number;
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
  if (options.expectedLagMs !== undefined && options.searchMs !== undefined) {
    const from = Math.max(0, Math.floor((options.expectedLagMs - options.searchMs) / frameMs));
    const to = Math.min(
      envelopeA.db.length,
      Math.ceil((options.expectedLagMs + options.searchMs) / frameMs) + envelopeB.db.length,
    );
    if (to - from < 2) return null;
    dbA = envelopeA.db.subarray(from, to);
    offsetFrames = from;
  }
  const onsetsA = getOnsetStrength({ rate: envelopeA.rate, db: dbA });
  const onsetsB = getOnsetStrength(envelopeB);
  if (onsetsA.length < 2 || onsetsB.length < 2) return null;
  const { values, zeroIndex } = crossCorrelate(onsetsA, onsetsB);

  let searchFrom = 0;
  let searchTo = values.length - 1;
  if (options.expectedLagMs !== undefined && options.searchMs !== undefined) {
    const center = Math.round(options.expectedLagMs / frameMs) - offsetFrames + zeroIndex;
    const searchFrames = Math.round(options.searchMs / frameMs);
    searchFrom = Math.max(0, center - searchFrames);
    searchTo = Math.min(values.length - 1, center + searchFrames);
  }
  let best = searchFrom;
  for (let i = searchFrom; i <= searchTo; i++) if (values[i]! > values[best]!) best = i;
  // Second highest peak outside ±1 s around the best one.
  const guard = Math.round(1000 / frameMs);
  let second = 0;
  for (let i = searchFrom; i <= searchTo; i++)
    if (Math.abs(i - best) > guard && values[i]! > second) second = values[i]!;

  // Parabola through the neighbours for fractions of a step.
  let frac = 0;
  if (best > 0 && best < values.length - 1) {
    const before = values[best - 1]!;
    const peak = values[best]!;
    const after = values[best + 1]!;
    const curvature = before - 2 * peak + after;
    if (curvature < 0) frac = (0.5 * (before - after)) / curvature;
  }
  const lagFrames = best - zeroIndex + offsetFrames + frac;
  const score = Math.max(0, values[best]!);
  return {
    lagMs: Math.round(lagFrames * frameMs),
    score: Math.round(score * 1000) / 1000,
    distinctness: second > 0 ? Math.round((score / second) * 100) / 100 : 99,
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
  for (let i = 2; i < envelope.db.length - 1; i++) {
    const peak = envelope.db[i]!;
    if (peak < envelope.db[i - 1]! || peak < envelope.db[i + 1]!) continue;
    const rise = peak - Math.min(envelope.db[i - 1]!, envelope.db[i - 2]!);
    if (rise < minRise || peak < floor + minAbove) continue;
    let minAfter = peak;
    for (let j = i + 1; j <= Math.min(envelope.db.length - 1, i + decayFrames); j++)
      minAfter = Math.min(minAfter, envelope.db[j]!);
    if (peak - minAfter < minDecay) continue;
    // At most one hit per 300 ms.
    const last = out.at(-1);
    if (last && i * frameMs - last.atMediaMs < 300) continue;
    out.push({ atMediaMs: Math.round(i * frameMs), riseDb: Math.round(rise), peakDb: Math.round(peak) });
  }
  return out;
}

// ── Loudness matching ────────────────────────────────────────────────────

/** What happens to a source's audio (rules in `packages/core/src/volume.ts`). */
export interface AppliedVolume {
  gainDb: number;
  compress: boolean;
}

/**
 * Gain and compressor of a source for the montage, null = unchanged. `speechLevelDb` is the measured speech level from
 * the audio analysis (null = not measured); it is only needed in “automatic” mode.
 */
export function getAppliedVolume(
  source: Pick<Source, "volumeMode" | "volumeManualGainDb" | "volumeCompress">,
  speechLevelDb: number | null,
): AppliedVolume | null {
  const volumeSetting = getVolumeSetting(source);
  const gainDb = getAppliedGainDb(volumeSetting, speechLevelDb);
  return isVolumeApplied(volumeSetting, gainDb) ? { gainDb, compress: volumeSetting.compress } : null;
}

/**
 * The matching FFmpeg filter chain, with the same values as when listening in the app (Web Audio):
 * gain, compressor with makeup gain, limiter. Empty if there is nothing to do.
 */
export function getAppliedVolumeFFmpegFilter(appliedVolume: AppliedVolume | null): string {
  if (!appliedVolume) return "";
  const parts = [`volume=${appliedVolume.gainDb.toFixed(1)}dB`];
  if (appliedVolume.compress) {
    const compressor = COMPRESSOR;
    parts.push(
      `acompressor=threshold=${toGain(compressor.thresholdDb).toFixed(5)}:ratio=${compressor.ratio}:knee=${toGain(compressor.kneeDb).toFixed(3)}` +
        `:attack=${compressor.attackMs}:release=${compressor.releaseMs}:makeup=${toGain(compressor.makeupDb).toFixed(3)}`,
    );
  }
  // level=disabled: otherwise alimiter raises the level itself.
  parts.push(`alimiter=limit=${toGain(LIMIT_DB).toFixed(3)}:level=disabled`);
  return parts.join(",");
}
