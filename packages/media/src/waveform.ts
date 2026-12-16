/**
 * Waveform peaks for a section of an audio or video file. FFmpeg decodes only the
 * requested window (seek via -ss before the input), mixed to mono. Meant for views
 * that show sections (transcribe, fine alignment); the envelope of the whole file comes from the
 * audio analysis (audio.ts).
 *
 * Context: the main process uses it to answer the UI's requests for a section
 * (`apps/desktop/src/main/ipc/review.ts`, drawn in `apps/desktop/src/renderer/rooms/timeline/WaveformStrip.tsx`), and
 * `packages/media/src/align.ts` compares two sections with it for the fine alignment. The type `Peaks` and the
 * scale for drawing are in `packages/core/src/waveform.ts`, so the UI can use them without Node.
 */
import type { Peaks } from "@feldspur/core";
import { runTool, STALL_MS } from "./process.ts";

export type { Peaks } from "@feldspur/core";

/** At most this many buckets per request. */
export const MAX_PEAK_BUCKETS = 8192;

/**
 * Sample rate for decoding a section of `sectionDurationMs`: enough values per bucket for the peaks to be right, but
 * coarse enough for long sections to be quick.
 */
export function getPeakSampleRate(sectionDurationMs: number, buckets: number): number {
  const sectionDurationSeconds = Math.max(0.001, sectionDurationMs / 1000);
  const wanted = Math.ceil((buckets * 32) / sectionDurationSeconds);
  const minimumSampleRate = sectionDurationSeconds > 600 ? 500 : 4000;
  return Math.min(16_000, Math.max(minimumSampleRate, wanted));
}

/**
 * Peaks of the section `fromMediaMs` to `toMediaMs` (ms from the start of the file) in `buckets` buckets. If the
 * section reaches past the end of the file, the buckets after it stay empty (0).
 */
export async function readPeaks(
  path: string,
  fromMediaMs: number,
  toMediaMs: number,
  buckets: number,
  options: { signal?: AbortSignal } = {},
): Promise<Peaks> {
  const from = Math.max(0, Math.round(fromMediaMs));
  const to = Math.max(from + 1, Math.round(toMediaMs));
  const bucketCount = Math.max(1, Math.min(MAX_PEAK_BUCKETS, Math.round(buckets)));
  const rate = getPeakSampleRate(to - from, bucketCount);
  const total = Math.max(1, Math.round(((to - from) / 1000) * rate));
  const min = new Float32Array(bucketCount);
  const max = new Float32Array(bucketCount);
  const sumOfSquares = new Float64Array(bucketCount);
  const count = new Uint32Array(bucketCount);
  let carry: Buffer = Buffer.alloc(0);
  let sampleIndex = 0;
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
        for (let offset = 0; offset < whole; offset += 4, sampleIndex++) {
          if (sampleIndex >= total) break;
          const sample = buffer.readFloatLE(offset);
          const bucket = Math.min(bucketCount - 1, Math.floor((sampleIndex * bucketCount) / total));
          if (sample < min[bucket]!) min[bucket] = sample;
          if (sample > max[bucket]!) max[bucket] = sample;
          sumOfSquares[bucket] = sumOfSquares[bucket]! + sample * sample;
          count[bucket] = count[bucket]! + 1;
        }
        carry = buffer.subarray(whole);
      },
    },
  );
  const rms = new Float32Array(bucketCount);
  for (let bucket = 0; bucket < bucketCount; bucket++)
    rms[bucket] = count[bucket] ? Math.sqrt(sumOfSquares[bucket]! / count[bucket]!) : 0;
  return { fromMediaMs: from, toMediaMs: to, bucketMs: (to - from) / bucketCount, min, max, rms };
}
