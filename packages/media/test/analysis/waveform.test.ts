/**
 * Waveform for the UI: scale of the peaks (`packages/core/src/waveform.ts`) and reading peaks from a
 * file (`packages/media/src/analysis/waveform.ts`).
 */
import { execFileSync } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vite-plus/test";
import { mergePeaks, getPeakLevel } from "@feldspur/core";
import { getDrawnPeakSampleRate, getPeakSampleRate, readPeaks } from "../../src/analysis/waveform.ts";
import { hasFFmpeg } from "../fixtures.ts";

describe("Waveform scale", () => {
  it.each`
    peak                | scale       | height  | what
    ${0}                | ${"log"}    | ${0}    | ${"Stille"}
    ${0.0005}           | ${"log"}    | ${0}    | ${"quieter than −60 dB"}
    ${1}                | ${"log"}    | ${1}    | ${"Vollaussteuerung"}
    ${-1}               | ${"log"}    | ${1}    | ${"Vollaussteuerung negativ"}
    ${10 ** (-30 / 20)} | ${"log"}    | ${0.5}  | ${"−30 dB"}
    ${0.25}             | ${"linear"} | ${0.25} | ${"linear unchanged"}
  `("$what ($scale) draws height $height", ({ peak, scale, height }) => {
    expect(getPeakLevel(peak, scale)).toBeCloseTo(height, 5);
  });

  it("combines two buckets each: minimum, maximum and mean level", () => {
    // Given: four buckets of 100 ms each
    const peaks = {
      fromMediaMs: 0,
      toMediaMs: 400,
      bucketMs: 100,
      min: Float32Array.from([-0.1, -0.5, 0, -0.2]),
      max: Float32Array.from([0.1, 0.2, 0.9, 0.3]),
      rms: Float32Array.from([0.1, 0.1, 0.1, 0.1]),
    };
    // When: two each are combined
    const merged = mergePeaks(peaks, 2);
    // Then: two buckets of 200 ms with the extremes of both
    expect([...merged.min]).toEqual([-0.5, -0.2].map((value) => Math.fround(value)));
    expect([...merged.max]).toEqual([0.2, 0.9].map((value) => Math.fround(value)));
    expect(merged.bucketMs).toBe(200);
    expect(merged.rms[0]).toBeCloseTo(0.1, 5);
  });

  it("decodes short windows finely, long ones coarsely", () => {
    // Two minutes on 4000 buckets: at least 1000 Hz; 10 s: 4000 Hz; eight hours: 500 Hz
    expect(getPeakSampleRate(120_000, 4000)).toBeGreaterThanOrEqual(1000);
    expect(getPeakSampleRate(10_000, 800)).toBe(4000);
    expect(getPeakSampleRate(8 * 3600_000, 1000)).toBe(500);
  });

  it("decodes what is drawn at the rate of the recording, up to a minute", () => {
    // Half a minute on 8192 columns would be decoded at 8738 Hz for comparing, without the high tones of a click.
    expect(getPeakSampleRate(30_000, 8192)).toBe(8739);
    expect(getDrawnPeakSampleRate(30_000, 8192)).toBe(48_000);
    expect(getDrawnPeakSampleRate(200, 100)).toBe(48_000);
    // A long section stays coarse.
    expect(getDrawnPeakSampleRate(120_000, 4000)).toBe(4000);
  });
});

describe.skipIf(!hasFFmpeg())("Waveform peaks from a file", () => {
  let folder = "";
  let wav = "";
  beforeAll(() => {
    folder = mkdtempSync(join(tmpdir(), "feldspur-wave-"));
    wav = join(folder, "ton.wav");
    // 2 s Stille, 1 s Ton (halbe Aussteuerung), 2 s Stille.
    execFileSync("ffmpeg", [
      "-v",
      "error",
      "-y",
      "-f",
      "lavfi",
      "-i",
      "aevalsrc=0.5*sin(2*PI*440*t)*between(t\\,2\\,3):s=16000:d=5",
      wav,
    ]);
  });
  afterAll(() => rmSync(folder, { recursive: true, force: true }));

  it("keeps the height of a click of 2 ms in half a minute when the peaks are drawn", async () => {
    // Given: silence with two milliseconds of a high tone, as the click of a pen
    const clickPath = join(folder, "klick.wav");
    const click = "aevalsrc=0.8*sin(2*PI*6000*t)*between(t\\,12\\,12.002):s=48000:d=30";
    execFileSync("ffmpeg", ["-v", "error", "-y", "-f", "lavfi", "-i", click, clickPath]);

    // When
    const peaks = await readPeaks(clickPath, 0, 30_000, 6144, { sampleRate: getDrawnPeakSampleRate(30_000, 6144) });
    const comparedPeaks = await readPeaks(clickPath, 0, 30_000, 6144);

    // Then: at the rate for comparing the click is nearly gone
    expect(Math.max(...peaks.max)).toBeGreaterThan(0.75);
    expect(Math.max(...comparedPeaks.max)).toBeLessThan(0.2);
  });

  it("finds the tone in the right bucket", async () => {
    // When: 5 s are read in 50 buckets (tone from 2 to 3 s)
    const peaks = await readPeaks(wav, 0, 5000, 50);
    // Then: silent before and after the tone, loud in the bucket at 2.5 s
    expect(peaks.max).toHaveLength(50);
    expect(peaks.bucketMs).toBe(100);
    expect(peaks.max[5]!).toBeLessThan(0.01);
    expect(peaks.max[25]!).toBeGreaterThan(0.45);
    expect(peaks.min[25]!).toBeLessThan(-0.45);
    expect(peaks.rms[25]!).toBeCloseTo(0.5 / Math.SQRT2, 1);
    expect(peaks.max[45]!).toBeLessThan(0.01);
  });

  it("reads only the requested section", async () => {
    // When: only 2.5 to 3.5 s are read
    const peaks = await readPeaks(wav, 2500, 3500, 10);
    // Then: tone in the first half, silence after it
    expect(peaks.fromMediaMs).toBe(2500);
    expect(Math.max(...peaks.max.subarray(0, 5))).toBeGreaterThan(0.45);
    expect(Math.max(...peaks.max.subarray(6))).toBeLessThan(0.01);
  });

  it("leaves buckets after the end of the file empty", async () => {
    // When: reading past the end of the file (5 s)
    const peaks = await readPeaks(wav, 4000, 6000, 20);
    // Then: the buckets after it stay empty
    expect(Math.max(...peaks.max.subarray(11))).toBe(0);
  });
});
