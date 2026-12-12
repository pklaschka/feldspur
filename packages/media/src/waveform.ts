/**
 * Waveform peaks for a section of an audio or video file. FFmpeg decodes only the
 * requested window (seek via -ss before the input), mixed to mono. Meant for views
 * that show sections (transcribe, fine alignment); the envelope of the whole file comes from the
 * audio analysis (audio.ts).
 *
 * Context: the main process uses it to answer the UI's requests for a section
 * (`apps/desktop/src/main/ipc/review.ts`, drawn in `apps/desktop/src/renderer/Waveform.tsx`), and
 * `packages/media/src/align.ts` compares two sections with it for the fine alignment. The type `Peaks` and the
 * scale for drawing are in `packages/core/src/waveform.ts`, so the UI can use them without Node.
 */
import type { Peaks } from "@feldspur/core";
import { runTool, STALL_MS } from "./process.ts";

export type { Peaks } from "@feldspur/core";

/** At most this many buckets per request. */
export const MAX_PEAK_BUCKETS = 8192;

/**
 * Sample rate for decoding a section of `sectionLengthMs`: enough values per bucket for the peaks to be right, but
 * coarse enough for long sections to be quick.
 */
export function peakSampleRate(sectionLengthMs: number, buckets: number): number {
  const sectionLengthSeconds = Math.max(0.001, sectionLengthMs / 1000);
  const wanted = Math.ceil((buckets * 32) / sectionLengthSeconds);
  const lo = sectionLengthSeconds > 600 ? 500 : 4000;
  return Math.min(16_000, Math.max(lo, wanted));
}

/**
 * Peaks of the section `fromMs` to `toMs` (ms from the start of the file) in `buckets` buckets. If the section reaches
 * past the end of the file, the buckets after it stay empty (0).
 */
export async function readPeaks(
  path: string,
  fromMs: number,
  toMs: number,
  buckets: number,
  options: { signal?: AbortSignal } = {},
): Promise<Peaks> {
  const from = Math.max(0, Math.round(fromMs));
  const to = Math.max(from + 1, Math.round(toMs));
  const n = Math.max(1, Math.min(MAX_PEAK_BUCKETS, Math.round(buckets)));
  const rate = peakSampleRate(to - from, n);
  const total = Math.max(1, Math.round(((to - from) / 1000) * rate));
  const min = new Float32Array(n);
  const max = new Float32Array(n);
  const sq = new Float64Array(n);
  const count = new Uint32Array(n);
  let carry: Buffer = Buffer.alloc(0);
  let i = 0;
  await runTool(
    "ffmpeg",
    [
      "-v",
      "error",
      "-nostdin",
      "-ss",
      (from / 1000).toFixed(3),
      "-t",
      ((to - from) / 1000).toFixed(3),
      "-i",
      path,
      "-map",
      "0:a:0",
      "-vn",
      "-ac",
      "1",
      "-ar",
      String(rate),
      "-f",
      "f32le",
      "-",
    ],
    {
      signal: options.signal,
      idleTimeoutMs: STALL_MS,
      onStdout: (chunk) => {
        // A sample is 4 bytes; ffmpeg's chunks do not end at this boundary. Keep the rest.
        const buffer: Buffer = carry.length ? Buffer.concat([carry, chunk]) : chunk;
        const whole = buffer.length - (buffer.length % 4);
        for (let o = 0; o < whole; o += 4, i++) {
          if (i >= total) break;
          const v = buffer.readFloatLE(o);
          const b = Math.min(n - 1, Math.floor((i * n) / total));
          if (v < min[b]!) min[b] = v;
          if (v > max[b]!) max[b] = v;
          sq[b] = sq[b]! + v * v;
          count[b] = count[b]! + 1;
        }
        carry = buffer.subarray(whole);
      },
    },
  );
  const rms = new Float32Array(n);
  for (let b = 0; b < n; b++) rms[b] = count[b] ? Math.sqrt(sq[b]! / count[b]!) : 0;
  return { fromMs: from, toMs: to, bucketMs: (to - from) / n, min, max, rms };
}
