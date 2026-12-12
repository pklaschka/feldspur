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
import { COMPRESSOR, dbToGain, effectiveGainDb, levelActive, LIMIT_DB, type Source } from "@feldspur/core";
import { runTool, STALL_MS } from "./process.ts";
import { bug } from "@feldspur/core/errors";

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
  let sumSq = 0;
  let n = 0;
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
          const v = buffer.readFloatLE(i);
          sumSq += v * v;
          if (++n === SAMPLES_PER_FRAME) {
            out.push(toDb(Math.sqrt(sumSq / n)));
            sumSq = 0;
            n = 0;
          }
        }
        carry = buffer.subarray(whole);
      },
    },
  );
  if (n > 0) out.push(toDb(Math.sqrt(sumSq / n)));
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

function percentile(values: Float32Array, p: number): number {
  if (values.length === 0) return DB_FLOOR;
  const sorted = values.toSorted();
  return sorted[Math.min(sorted.length - 1, Math.floor(p * sorted.length))]!;
}

// ── Idle gaps and loud passages ──────────────────────────────────────────

/** Range within a file, in ms from the start of the file (not time of day). */
export interface Interval {
  startMs: number;
  endMs: number;
}

export interface LoudEvent {
  /** Loudest point of the event, in ms from the start of the file. */
  atMs: number;
  /** How far above the noise floor, in dB. */
  aboveFloorDb: number;
}

export interface IdleAnalysis {
  /** Grundrauschen (10. Perzentil), in dBFS. */
  noiseFloorDb: number;
  /** Silent ranges from the minimum length, in ms from the start of the file. */
  idle: Interval[];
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
  const minIdle = options.minIdleMs ?? 5 * 60_000;
  const silenceMargin = options.silenceMarginDb ?? 10;
  const loudMargin = options.loudMarginDb ?? 20;
  const frameMs = 1000 / envelope.rate;
  const window = Math.max(1, Math.round((options.windowMs ?? 5_000) / frameMs));
  const minActive = Math.max(1, Math.round((options.minActiveMs ?? 1_000) / frameMs));
  const floor = percentile(envelope.db, 0.1);

  const windows = Math.ceil(envelope.db.length / window);
  const active = new Uint8Array(windows);
  for (let w = 0; w < windows; w++) {
    let loud = 0;
    for (let i = w * window; i < Math.min(envelope.db.length, (w + 1) * window); i++)
      if (envelope.db[i]! >= floor + silenceMargin) loud++;
    active[w] = loud >= minActive ? 1 : 0;
  }

  const idle: Interval[] = [];
  let start = -1;
  for (let w = 0; w <= windows; w++) {
    const quiet = w < windows && !active[w];
    if (quiet && start < 0) start = w;
    if (!quiet && start >= 0) {
      const startMs = Math.round(start * window * frameMs);
      const endMs = Math.round(Math.min(w * window, envelope.db.length) * frameMs);
      if (endMs - startMs >= minIdle) idle.push({ startMs, endMs });
      start = -1;
    }
  }

  const loudInIdle: LoudEvent[] = [];
  for (const interval of idle) {
    const a = Math.round(interval.startMs / frameMs);
    const b = Math.min(envelope.db.length, Math.round(interval.endMs / frameMs));
    let i = a;
    while (i < b) {
      if (envelope.db[i]! >= floor + loudMargin) {
        let peak = i;
        let j = i;
        while (j < b && envelope.db[j]! >= floor + loudMargin) {
          if (envelope.db[j]! > envelope.db[peak]!) peak = j;
          j++;
        }
        loudInIdle.push({ atMs: Math.round(peak * frameMs), aboveFloorDb: Math.round(envelope.db[peak]! - floor) });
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
export function onsetStrength(envelope: Envelope): Float32Array {
  const out = new Float32Array(envelope.db.length);
  // Rises below ONSET_GATE_DB are noise and would bury the peaks in long, quiet recordings.
  for (let i = 1; i < envelope.db.length; i++)
    out[i] = Math.max(0, envelope.db[i]! - envelope.db[i - 1]! - ONSET_GATE_DB);
  // Zero mean and normalized, so the correlation lies between −1 and 1.
  let mean = 0;
  for (const v of out) mean += v;
  mean /= out.length || 1;
  let sq = 0;
  for (let i = 0; i < out.length; i++) {
    out[i] = out[i]! - mean;
    sq += out[i]! * out[i]!;
  }
  const norm = Math.sqrt(sq) || 1;
  for (let i = 0; i < out.length; i++) out[i] = out[i]! / norm;
  return out;
}

/** Minimum rise from one envelope value to the next (dB) from which `onsetStrength` counts it. */
const ONSET_GATE_DB = 4;

function nextPow2(n: number): number {
  let p = 1;
  while (p < n) p <<= 1;
  return p;
}

/** In-place Radix-2-FFT. */
function fft(re: Float64Array, im: Float64Array, inverse: boolean): void {
  const n = re.length;
  for (let i = 1, j = 0; i < n; i++) {
    let bit = n >> 1;
    for (; j & bit; bit >>= 1) j ^= bit;
    j ^= bit;
    if (i < j) {
      [re[i], re[j]] = [re[j]!, re[i]!];
      [im[i], im[j]] = [im[j]!, im[i]!];
    }
  }
  for (let length = 2; length <= n; length <<= 1) {
    const ang = ((inverse ? 2 : -2) * Math.PI) / length;
    const wr = Math.cos(ang);
    const wi = Math.sin(ang);
    for (let i = 0; i < n; i += length) {
      let cr = 1;
      let ci = 0;
      for (let k = 0; k < length / 2; k++) {
        const a = i + k;
        const b = a + length / 2;
        const tr = re[b]! * cr - im[b]! * ci;
        const ti = re[b]! * ci + im[b]! * cr;
        re[b] = re[a]! - tr;
        im[b] = im[a]! - ti;
        re[a] = re[a]! + tr;
        im[a] = im[a]! + ti;
        const ncr = cr * wr - ci * wi;
        ci = cr * wi + ci * wr;
        cr = ncr;
      }
    }
  }
  if (inverse) {
    for (let i = 0; i < n; i++) {
      re[i] = re[i]! / n;
      im[i] = im[i]! / n;
    }
  }
}

/** corr[k] = Σ a[i + k] · b[i] for k = −(b.length−1) … a.length−1. */
function crossCorrelate(a: Float32Array, b: Float32Array): { values: Float64Array; zeroIndex: number } {
  const n = nextPow2(a.length + b.length);
  const ar = new Float64Array(n);
  const ai = new Float64Array(n);
  const br = new Float64Array(n);
  const bi = new Float64Array(n);
  ar.set(a);
  br.set(b);
  fft(ar, ai, false);
  fft(br, bi, false);
  for (let i = 0; i < n; i++) {
    // A · conj(B)
    const r = ar[i]! * br[i]! + ai[i]! * bi[i]!;
    const im = ai[i]! * br[i]! - ar[i]! * bi[i]!;
    ar[i] = r;
    ai[i] = im;
  }
  fft(ar, ai, true);
  const values = new Float64Array(a.length + b.length - 1);
  for (let k = -(b.length - 1); k < a.length; k++) values[k + b.length - 1] = ar[(k + n) % n]!;
  return { values, zeroIndex: b.length - 1 };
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
export function estimateOffset(envelope: Envelope, b: Envelope, options: OffsetOptions = {}): OffsetEstimate | null {
  if (envelope.rate !== b.rate) throw bug("media/audio", "envelopes with different rates");
  const frameMs = 1000 / envelope.rate;
  let offsetFrames = 0;
  let aEnv = envelope.db;
  // With a known offset only look at the matching section of A: saves time for long recordings.
  if (options.expectedLagMs !== undefined && options.searchMs !== undefined) {
    const from = Math.max(0, Math.floor((options.expectedLagMs - options.searchMs) / frameMs));
    const to = Math.min(
      envelope.db.length,
      Math.ceil((options.expectedLagMs + options.searchMs) / frameMs) + b.db.length,
    );
    if (to - from < 2) return null;
    aEnv = envelope.db.subarray(from, to);
    offsetFrames = from;
  }
  const oa = onsetStrength({ rate: envelope.rate, db: aEnv });
  const ob = onsetStrength(b);
  if (oa.length < 2 || ob.length < 2) return null;
  const { values, zeroIndex } = crossCorrelate(oa, ob);

  let lo = 0;
  let hi = values.length - 1;
  if (options.expectedLagMs !== undefined && options.searchMs !== undefined) {
    const center = Math.round(options.expectedLagMs / frameMs) - offsetFrames + zeroIndex;
    const w = Math.round(options.searchMs / frameMs);
    lo = Math.max(0, center - w);
    hi = Math.min(values.length - 1, center + w);
  }
  let best = lo;
  for (let i = lo; i <= hi; i++) if (values[i]! > values[best]!) best = i;
  // Second highest peak outside ±1 s around the best one.
  const guard = Math.round(1000 / frameMs);
  let second = 0;
  for (let i = lo; i <= hi; i++) if (Math.abs(i - best) > guard && values[i]! > second) second = values[i]!;

  // Parabola through the neighbours for fractions of a step.
  let frac = 0;
  if (best > 0 && best < values.length - 1) {
    const y0 = values[best - 1]!;
    const y1 = values[best]!;
    const y2 = values[best + 1]!;
    const d = y0 - 2 * y1 + y2;
    if (d < 0) frac = (0.5 * (y0 - y2)) / d;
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
  atMs: number;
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
  const floor = percentile(envelope.db, 0.1);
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
    if (last && i * frameMs - last.atMs < 300) continue;
    out.push({ atMs: Math.round(i * frameMs), riseDb: Math.round(rise), peakDb: Math.round(peak) });
  }
  return out;
}

// ── Loudness matching ────────────────────────────────────────────────────

/** What happens to a source's audio (rules in `packages/core/src/level.ts`). */
export interface AudioLevel {
  gainDb: number;
  compress: boolean;
}

/**
 * Gain and compressor of a source for the montage, null = unchanged. `measuredDb` is the measured speech level from the
 * audio analysis (null = not measured); it is only needed in “automatic” mode.
 */
export function audioLevelOf(
  s: Pick<Source, "levelMode" | "levelGainDb" | "levelCompress">,
  measuredDb: number | null,
): AudioLevel | null {
  const gainDb = effectiveGainDb(s, measuredDb);
  return levelActive(s, gainDb) ? { gainDb, compress: s.levelCompress } : null;
}

/**
 * The matching FFmpeg filter chain, with the same values as when listening in the app (Web Audio):
 * gain, compressor with makeup gain, limiter. Empty if there is nothing to do.
 */
export function levelFilter(level: AudioLevel | null): string {
  if (!level) return "";
  const parts = [`volume=${level.gainDb.toFixed(1)}dB`];
  if (level.compress) {
    const c = COMPRESSOR;
    parts.push(
      `acompressor=threshold=${dbToGain(c.thresholdDb).toFixed(5)}:ratio=${c.ratio}:knee=${dbToGain(c.kneeDb).toFixed(3)}` +
        `:attack=${c.attackMs}:release=${c.releaseMs}:makeup=${dbToGain(c.makeupDb).toFixed(3)}`,
    );
  }
  // level=disabled: otherwise alimiter raises the level itself.
  parts.push(`alimiter=limit=${dbToGain(LIMIT_DB).toFixed(3)}:level=disabled`);
  return parts.join(",");
}
