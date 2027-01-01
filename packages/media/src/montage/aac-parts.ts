/**
 * Encodes an audio track to AAC in parts at the same time (issue #249). ffmpeg's AAC encoder uses only one core and
 * manages about 50 to 110 times real time per track; for long sessions the export waited for the audio at the end. Here
 * the track is cut into parts of two minutes, each part encoded on its own and the result joined without re-encoding.
 *
 * So nothing clicks at the seams: AAC works in blocks of 1024 samples that overlap with the block before. All parts are
 * therefore aligned to the same 1024 grid of the whole track, and each part is encoded with some lead-in and lead-out
 * (the same audio as in the neighbouring part). The blocks from lead-in and lead-out are discarded; at the seam the
 * last block of one part is thus followed by exactly the block that would have followed when encoding in one piece. A
 * short track (one part) is bit-identical to encoding in one piece.
 *
 * Context: helper module of `montage-video.ts` (“Ausgeben”, export step). Input are the montage's raw audio pieces
 * (PCM, 16 bit, stereo), output is one .m4a file per audio track for the cache.
 */
import { createWriteStream } from "node:fs";
import { open, readFile, rm, stat, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { finished } from "node:stream/promises";
import { runTool } from "../process.ts";
import { createBugError } from "@feldspur/core/errors";

export interface AacPartsOptions {
  /** Raw audio pieces in their order: PCM, 16 bit, stereo, without header. */
  pcmFiles: string[];
  /** Sample rate of the pieces in Hz. */
  rate: number;
  /** Bit rate for ffmpeg, e.g. "160k". */
  bitrate: string;
  /** Fertige Tonspur (.m4a). */
  out: string;
  /** Working folder and name prefix for the intermediate files. */
  folder: string;
  tag: string;
  /** Limits how many parts are encoded at the same time across all audio tracks (see `limiter`). */
  slot: <T>(work: () => Promise<T>) => Promise<T>;
  abortSignal?: AbortSignal | undefined;
  /** Length of a part in blocks; shorter only for tests. */
  partBlocks?: number;
}

/** Samples per AAC block. */
const BLOCK = 1024;
/** Bytes per sampling point in the raw audio (16 bit, stereo). */
const BYTES = 4;
/** Length of a part in blocks: 5625 × 1024 samples are exactly two minutes at 48 kHz. */
const PART_BLOCKS = 5625;
/**
 * Lead-in in blocks (a good five seconds): that is how long the encoder's rate control needs after a restart until it
 * computes as in the middle of the track. Measured on pink noise: with 32 blocks the first seconds after the seam are a
 * good 2 dB noisier than when encoded in one piece, with 256 blocks no difference is measurable anymore.
 */
const LEAD = 256;
/** Lead-out in blocks: the encoder looks one block ahead to choose the window shape. */
const TAIL = 4;

/** Encodes the pieces of an audio track to AAC in parts at the same time and writes them as .m4a to `out`. */
export async function encodeAacParts(options: AacPartsOptions): Promise<void> {
  const { abortSignal } = options;
  const run = (args: string[]) =>
    runTool("ffmpeg", ["-hide_banner", "-loglevel", "error", "-y", ...args], { abortSignal });
  const files = await Promise.all(
    options.pcmFiles.map(async (path) => ({ path, samples: Math.floor((await stat(path)).size / BYTES) })),
  );
  const total = files.reduce((sampleSum, file) => sampleSum + file.samples, 0);
  const part = (options.partBlocks ?? PART_BLOCKS) * BLOCK;
  // The last part may be up to one and a half parts long, so no tiny remainder is encoded on its own.
  const count = Math.max(1, Math.round(total / part));
  // Blocks of the whole track: one encoder priming block, then one per started 1024 samples.
  const blocks = Math.ceil(total / BLOCK) + 1;
  const encodedParts = await Promise.all(
    Array.from({ length: count }, (_, partIndex) =>
      options.slot(async () => {
        abortSignal?.throwIfAborted();
        const last = partIndex === count - 1;
        // Lead-in: the same audio as at the end of the previous part, at most back to the start of the track.
        const lead = Math.min(LEAD, (partIndex * part) / BLOCK);
        const from = partIndex * part - lead * BLOCK;
        const to = last ? total : Math.min(total, (partIndex + 1) * part + TAIL * BLOCK);
        const pcm = join(options.folder, `${options.tag}-teil${partIndex}.pcm`);
        const aac = join(options.folder, `${options.tag}-teil${partIndex}.aac`);
        await copySamples(files, from, to, pcm);
        await run([
          "-f",
          "s16le",
          "-ar",
          String(options.rate),
          "-ac",
          "2",
          "-i",
          pcm,
          "-c:a",
          "aac",
          "-b:a",
          options.bitrate,
          aac,
        ]);
        await rm(pcm, { force: true });
        // Keep: without the lead-in (and the one block the encoder itself puts in front) exactly the blocks
        // of this part; the first part keeps its encoder priming, the last one everything up to the end.
        const data = await readFile(aac);
        const starts = findAdtsBlockStarts(data);
        const skip = partIndex === 0 ? 0 : lead + 1;
        const keep = last ? starts.length - 1 - skip : part / BLOCK + (partIndex === 0 ? 1 : 0);
        if (keep <= 0 || skip + keep > starts.length - 1)
          throw createBugError(
            "media/aac-parts",
            `Audio track ${options.tag}: part ${partIndex} has too few AAC blocks`,
          );
        await writeFile(aac, data.subarray(starts[skip], starts[skip + keep]));
        return { aac, blocks: keep };
      }),
    ),
  );
  abortSignal?.throwIfAborted();
  const found = encodedParts.reduce((blockSum, encodedPart) => blockSum + encodedPart.blocks, 0);
  if (found !== blocks)
    throw createBugError("media/aac-parts", `Audio track ${options.tag}: ${found} instead of ${blocks} AAC blocks`);
  // Join, then wrap into .m4a without encoding. The bitstream filter sets the times as ffmpeg writes them when encoding
  // in one piece: the first block is the encoder's priming (it comes before time 0), the last one ends with the audio.
  const joined = join(options.folder, `${options.tag}.aac`);
  const target = createWriteStream(joined);
  try {
    for (const encodedPart of encodedParts) {
      if (!target.write(await readFile(encodedPart.aac))) await new Promise<void>((go) => target.once("drain", go));
      await rm(encodedPart.aac, { force: true });
    }
  } finally {
    target.end();
    await finished(target);
  }
  const rest = total - (blocks - 2) * BLOCK;
  const times = `setts=ts=TS-${BLOCK}/${options.rate}/TB:duration=if(eq(N\\,${blocks - 1})\\,${rest}/${options.rate}/TB\\,DURATION)`;
  await run(["-i", joined, "-c", "copy", "-bsf:a", times, options.out]);
  await rm(joined, { force: true });
}

/** At most `limit` tasks at the same time; more wait until one is done. */
export function createLimiter(limit: number): <T>(work: () => Promise<T>) => Promise<T> {
  let free = Math.max(1, limit);
  const waiting: (() => void)[] = [];
  return async (work) => {
    if (free > 0) free--;
    else await new Promise<void>((go) => waiting.push(go));
    try {
      return await work();
    } finally {
      const next = waiting.shift();
      if (next) next();
      else free++;
    }
  };
}

/** Writes samples `from` to `to` (counted across all pieces) as raw audio to `out`. */
async function copySamples(files: { path: string; samples: number }[], from: number, to: number, out: string) {
  const target = createWriteStream(out);
  const buffer = Buffer.allocUnsafe(1 << 20);
  let start = 0;
  try {
    for (const file of files) {
      const fromSample = Math.max(from, start);
      const toSample = Math.min(to, start + file.samples);
      if (fromSample < toSample) {
        const fileHandle = await open(file.path, "r");
        try {
          let position = (fromSample - start) * BYTES;
          const end = (toSample - start) * BYTES;
          while (position < end) {
            const { bytesRead } = await fileHandle.read(buffer, 0, Math.min(buffer.length, end - position), position);
            if (!bytesRead)
              throw createBugError("media/aac-parts", `Audio piece is shorter than expected: ${file.path}`);
            position += bytesRead;
            if (!target.write(Buffer.from(buffer.subarray(0, bytesRead))))
              await new Promise<void>((go) => target.once("drain", go));
          }
        } finally {
          await fileHandle.close();
        }
      }
      start += file.samples;
    }
  } finally {
    target.end();
    await finished(target);
  }
}

/** Starts of the AAC blocks in an ADTS file (each block carries its length in the header). */
function findAdtsBlockStarts(data: Buffer): number[] {
  const starts: number[] = [];
  let position = 0;
  while (position + 7 <= data.length) {
    if (data[position] !== 0xff || (data[position + 1]! & 0xf0) !== 0xf0)
      throw createBugError("media/aac-parts", "AAC data is not readable");
    const length = ((data[position + 3]! & 0x03) << 11) | (data[position + 4]! << 3) | (data[position + 5]! >> 5);
    if (length < 7) throw createBugError("media/aac-parts", "AAC data is not readable");
    starts.push(position);
    position += length;
  }
  starts.push(position);
  return starts;
}
