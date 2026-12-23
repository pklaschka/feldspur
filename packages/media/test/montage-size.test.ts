/**
 * Estimate of the montage video's file size before exporting (`estimateMontageBytes` in
 * `packages/media/src/montage-size.ts`).
 */
import { type MontageShot } from "../src/montage-shots.ts";
import { estimateMontageBytes, estimateMontageBytesPerHour } from "../src/montage-size.ts";
import { describe, expect, it } from "vite-plus/test";
import { DEFAULT_FORMAT } from "../src/layout.ts";
import type { SessionTranscript } from "../src/session-transcript.ts";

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
const estimateBytes = (shots: MontageShot[], format = DEFAULT_FORMAT) =>
  estimateMontageBytes({} as SessionTranscript, format, shots);

describe("Estimating the size of the montage video", () => {
  it("computes one hour of running video with audio as a good 1.4 GB", () => {
    // 3000 kbit/s Bild + 160 kbit/s Ton, 3600 s
    expect(estimateBytes([createMontageShot(60, { videos: 1, audios: ["rec"] })]).video).toBe(1_422_000_000);
  });

  it("hardly counts stretches without video and without audio", () => {
    // Given: one hour of only card and time of day (real-time gap)
    // Then: 600 kbit/s, 270 MB instead of 1.4 GB
    expect(estimateBytes([createMontageShot(60)]).video).toBe(270_000_000);
  });

  it("adds per device only the time in which it has audio, and only from two devices", () => {
    expect(estimateBytes([createMontageShot(60, { audios: ["rec"] })]).deviceTracks).toBe(0);
    // Given: recorder one hour, phone half an hour
    const parts = [createMontageShot(30, { audios: ["rec", "handy"] }), createMontageShot(30, { audios: ["rec"] })];
    // Then: 1.5 hours at 128 kbit/s
    expect(estimateBytes(parts).deviceTracks).toBe(86_400_000);
  });

  it("estimates one hour with running video as large as such a shot, times what the computer learned", () => {
    const shot = createMontageShot(60, { videos: 1, audios: ["rec"] });
    for (const quality of ["small", "balanced", "high"] as const) {
      const format = { ...DEFAULT_FORMAT, quality };
      expect(estimateMontageBytesPerHour(format, 0.5)).toBe(estimateBytes([shot], format).video / 2);
    }
  });

  it("counts running video smaller in low and larger in high quality, the audio the same", () => {
    const shot = createMontageShot(60, { videos: 1 });
    const balancedBytes = estimateBytes([shot]).video;
    expect(estimateBytes([shot], { ...DEFAULT_FORMAT, quality: "small" }).video / balancedBytes).toBeCloseTo(0.55);
    expect(estimateBytes([shot], { ...DEFAULT_FORMAT, quality: "high" }).video / balancedBytes).toBeCloseTo(1.9);
    expect(
      estimateBytes([createMontageShot(60, { audios: ["a", "b"] })], { ...DEFAULT_FORMAT, quality: "high" }),
    ).toMatchObject({ deviceTracks: estimateBytes([createMontageShot(60, { audios: ["a", "b"] })]).deviceTracks });
  });
});
