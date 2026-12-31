/**
 * Estimate of the montage video's file size before exporting (`estimateMontageBytes` in
 * `packages/media/src/montage/montage-size.ts`).
 */
import { type MontageShot } from "../../src/montage/montage-shots.ts";
import { estimateMontageBytes, estimateMontageBytesPerHour } from "../../src/montage/montage-size.ts";
import { describe, expect, it } from "vite-plus/test";
import type { MontageQuality } from "../../src/montage/layout.shared.ts";
import { DEFAULT_FORMAT } from "../../src/montage/layout.shared.ts";
import type { SessionTranscript } from "../../src/session-transcript/session-transcript-model.shared.ts";

describe("Estimating the size of the montage video", () => {
  it("computes one hour of running video with audio as a good 1.4 GB", () => {
    // 3000 kbit/s Bild + 160 kbit/s Ton, 3600 s
    expect(estimateBytes([createMontageShot(60, { videos: 1, audios: ["rec"] })]).video).toBe(1_422_000_000);
  });

  it("hardly counts stretches without video and without audio", () => {
    // Given: one hour of only card and time of day (real-time gap)
    // Then: 100 kbit/s, 45 MB instead of 1.4 GB
    expect(estimateBytes([createMontageShot(60)]).video).toBe(45_000_000);
  });

  it("adds per device only the time in which it has audio, and only from two devices", () => {
    expect(estimateBytes([createMontageShot(60, { audios: ["rec"] })]).deviceTracks).toBe(0);
    // Given: recorder one hour, phone half an hour
    const parts = [createMontageShot(30, { audios: ["rec", "handy"] }), createMontageShot(30, { audios: ["rec"] })];
    // Then: 1.5 hours at 128 kbit/s
    expect(estimateBytes(parts).deviceTracks).toBe(86_400_000);
  });

  it("estimates one hour with running video as large as such a shot, times what the computer learned", () => {
    const shots = [createMontageShot(60, { videos: 1, audios: ["rec"] })];
    for (const quality of ["small", "balanced", "high"] as const) {
      const format = { ...DEFAULT_FORMAT, quality };
      const { video } = estimateMontageBytes({} as SessionTranscript, format, { shots, sizeFactor: 0.5 });
      expect(estimateMontageBytesPerHour(format, 0.5)).toBe(video);
    }
  });

  it("applies what the computer learned to the picture, not to the sound", () => {
    const shots = [createMontageShot(60, { videos: 1, audios: ["a", "b"] })];
    const base = estimateMontageBytes({} as SessionTranscript, DEFAULT_FORMAT, { shots });
    const halved = estimateMontageBytes({} as SessionTranscript, DEFAULT_FORMAT, { shots, sizeFactor: 0.5 });
    expect(base.video - halved.video).toBe(base.picture / 2);
    expect(halved.deviceTracks).toBe(base.deviceTracks);
  });

  it.each`
    quality       | estimatedMegabytes | actualMegabytes
    ${"small"}    | ${10.9}            | ${9.7}
    ${"balanced"} | ${23.7}            | ${20.3}
    ${"high"}     | ${51.8}            | ${43.6}
  `(
    "comes within a fifth of a minute of video exported on a Mac in quality $quality ($actualMegabytes MB)",
    ({ quality, estimatedMegabytes, actualMegabytes }) => {
      const shot = createMontageShot(1, { videos: 1, audios: ["camera"] });
      const megabytes = estimateBytes([shot], { ...DEFAULT_FORMAT, quality }).video / 1e6;
      expect(megabytes).toBeCloseTo(estimatedMegabytes, 1);
      expect(Math.abs(megabytes / actualMegabytes - 1)).toBeLessThan(0.2);
    },
  );

  it.each`
    platform    | small   | high
    ${"darwin"} | ${0.43} | ${2.25}
    ${"linux"}  | ${0.61} | ${1.8}
    ${"win32"}  | ${0.5}  | ${2.05}
  `("counts the quality levels as the encoder of $platform does, the sound the same", ({ platform, small, high }) => {
    const estimateLevelBytes = (quality: MontageQuality) =>
      estimateMontageBytes(
        {} as SessionTranscript,
        { ...DEFAULT_FORMAT, quality },
        { shots: [createMontageShot(60, { videos: 1 })], platform },
      ).video;
    expect(estimateLevelBytes("small") / estimateLevelBytes("balanced")).toBeCloseTo(small);
    expect(estimateLevelBytes("high") / estimateLevelBytes("balanced")).toBeCloseTo(high);
    expect(
      estimateBytes([createMontageShot(60, { audios: ["a", "b"] })], { ...DEFAULT_FORMAT, quality: "high" }),
    ).toMatchObject({ deviceTracks: estimateBytes([createMontageShot(60, { audios: ["a", "b"] })]).deviceTracks });
  });
});

/** Montage shot of `min` minutes with running videos and audio sources (device IDs). */
function createMontageShot(min: number, { videos = 0, audios = [] as string[] } = {}): MontageShot {
  const createMediaRef = (deviceId?: string) => ({ source: { deviceId } }) as unknown as MontageShot["videos"][number];
  return {
    startFrame: 0,
    endFrame: min * 60 * 25,
    kind: "episode",
    startPlainDateTimeMs: 0,
    title: "",
    body: "",
    videos: Array.from({ length: videos }, () => createMediaRef()),
    audios: audios.map((audio) => createMediaRef(audio)),
  } as MontageShot;
}
function estimateBytes(shots: MontageShot[], format = DEFAULT_FORMAT) {
  return estimateMontageBytes({} as SessionTranscript, format, { shots, platform: "darwin" });
}
