/**
 * Encode an audio track in parts at the same time (`encodeAacParts` in `packages/media/src/montage/aac-parts.ts`, issue #249):
 * the
 * result must fit in like a track encoded in one piece (same length, same times) and must not click at the
 * seams.
 */
import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vite-plus/test";
import { encodeAacParts, createLimiter } from "../../src/montage/aac-parts.ts";
import { runFFmpeg, hasFFmpeg } from "../fixtures.ts";

const RATE = 48_000;
/** Parts of 300 blocks (6.4 s) instead of two minutes, so the test has several seams with little audio. */
const PART_BLOCKS = 300;

describe.skipIf(!hasFFmpeg())("Tonspur in Teilen kodieren", () => {
  let folder: string;
  /** Raw audio of the whole track and the same audio in two pieces of unequal length, as the montage delivers them. */
  let all: string;
  let pieces: string[];
  let direct: string;

  beforeAll(() => {
    folder = mkdtempSync(join(tmpdir(), "feldspur-aac-"));
    all = join(folder, "alles.pcm");
    // Given: 20.3 s of audio from noise with varying loudness and a steady tone, encoded in one piece for comparison.
    runFFmpeg(
      "-f",
      "lavfi",
      "-i",
      "anoisesrc=r=48000:c=pink:a=0.4:d=20.3:seed=7,tremolo=f=3:d=0.9[n];sine=f=330:r=48000:d=20.3,volume=0.2[s];[n][s]amix=inputs=2:normalize=0,aformat=channel_layouts=stereo",
      "-f",
      "s16le",
      all,
    );
    const raw = readFileSync(all);
    const cutAtByte = 4 * 313_337;
    pieces = [join(folder, "stueck0.pcm"), join(folder, "stueck1.pcm")];
    writeFileSync(pieces[0]!, raw.subarray(0, cutAtByte));
    writeFileSync(pieces[1]!, raw.subarray(cutAtByte));
    direct = join(folder, "direkt.m4a");
    runFFmpeg("-f", "s16le", "-ar", String(RATE), "-ac", "2", "-i", all, "-c:a", "aac", "-b:a", "160k", direct);
  });
  afterAll(() => rmSync(folder, { recursive: true, force: true }));

  const encode = (out: string, partBlocks?: number) =>
    encodeAacParts({
      pcmFiles: pieces,
      rate: RATE,
      bitrate: "160k",
      out,
      folder,
      tag: "spur",
      slot: createLimiter(3),
      ...(partBlocks ? { partBlocks } : {}),
    });

  it("a short track from one part is the same as encoded in one piece", async () => {
    const out = join(folder, "one-part.m4a");
    await encode(out);
    expect(probePackets(out)).toEqual(probePackets(direct));
    expect(probeDuration(out)).toBeCloseTo(20.3, 3);
  });

  it("several parts make one track with the same times and the same length", async () => {
    const out = join(folder, "teile.m4a");
    await encode(out, PART_BLOCKS);
    const getPacketTimes = (file: string) =>
      probePackets(file).map((packetLine) => packetLine.split(",").slice(0, 2).join());
    expect(getPacketTimes(out)).toEqual(getPacketTimes(direct));
    expect(probeDuration(out)).toBeCloseTo(20.3, 3);
    // Intermediate files are cleaned up.
    expect(() => readFileSync(join(folder, "spur.aac"))).toThrow();
  });

  it("at the seams the audio sounds like everywhere else", async () => {
    const out = join(folder, "naehte.m4a");
    await encode(out, PART_BLOCKS);
    const original = new Int16Array(readFileSync(all).buffer.slice(0));
    const whole = decode(direct);
    const parts = decode(out);
    expect(parts.length).toBe(whole.length);
    // Then: around each seam the audio deviates from the original no more than the track encoded in one piece at the
    // same
    // place (except for the encoder's usual margin). A click would be many times that.
    const blocks = Math.floor(original.length / 2048);
    for (let seam = PART_BLOCKS; seam < blocks - 2; seam += PART_BLOCKS) {
      for (const block of [seam - 1, seam, seam + 1, seam + 2]) {
        expect(getDeviation(original, parts, block)).toBeLessThan(1.5 * getDeviation(original, whole, block) + 50);
      }
    }
  });
});

/**
 * Times and sizes of all AAC blocks of a file, one line each "start,duration,size". The last block has no duration:
 * depending on the ffmpeg version, encoded in one piece it ends with the audio or only with the full block; the track's
 * length
 * is checked by `duration`.
 */
function probePackets(file: string): string[] {
  const lines = execFileSync("ffprobe", [
    "-v",
    "error",
    "-show_entries",
    "packet=pts,duration,size",
    "-of",
    "csv=p=0",
    file,
  ])
    .toString()
    .trim()
    .split(/\r?\n/);
  const last = lines.pop()!.split(",");
  return [...lines, `${last[0]},,${last[2]}`];
}

/** Duration of the audio track in seconds, as players read it. */
function probeDuration(file: string): number {
  return Number(
    execFileSync("ffprobe", ["-v", "error", "-show_entries", "stream=duration", "-of", "csv=p=0", file]).toString(),
  );
}

/** Decoded audio as samples (16 bit, stereo, channels interleaved). */
function decode(file: string): Int16Array {
  const raw = execFileSync("ffmpeg", ["-v", "error", "-i", file, "-f", "s16le", "-"], { maxBuffer: 1 << 28 });
  return new Int16Array(raw.buffer, raw.byteOffset, raw.length / 2);
}

/** Mean deviation of two audio sequences in AAC block `block` (1024 samples, stereo). */
function getDeviation(samplesA: Int16Array, samplesB: Int16Array, block: number): number {
  let sum = 0;
  for (let index = block * 2048; index < (block + 1) * 2048; index++) sum += (samplesA[index]! - samplesB[index]!) ** 2;
  return Math.sqrt(sum / 2048);
}
