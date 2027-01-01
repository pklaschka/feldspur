/**
 * Montage video where no video runs (`renderMontage` in `packages/media/src/montage/montage-video.ts`): there is one frame
 * per second instead of the same one 25 times (issue #249). Image track and audio still stay the same length.
 */
import { planShots } from "../../src/montage/montage-shots.ts";
import type { PlainDateTimeMs } from "@feldspur/core/time";
import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { ProjectStore } from "@feldspur/core";
import { afterAll, beforeAll, describe, expect, it } from "vite-plus/test";
import { applyImport, scanPaths } from "../../src/import/import.ts";
import { renderMontage, type OverlayRenderer } from "../../src/montage/montage-video.ts";
import { createSessionTranscript } from "../../src/session-transcript/session-transcript.ts";
import { hasFFmpeg, makeAudio, makeVideo } from "../fixtures.ts";
import { DEFAULT_FORMAT } from "../../src/montage/layout.shared.ts";

const FPS = DEFAULT_FORMAT.fps;

describe.skipIf(!hasFFmpeg())("Montage video without running video", () => {
  let folder: string;
  let store: ProjectStore;
  let sessionId: string;

  beforeAll(async () => {
    folder = mkdtempSync(join(tmpdir(), "feldspur-montage-stills-"));
    const raw = join(folder, "roh");
    mkdirSync(raw);
    // 8.5 s of audio; 3 s of video in the middle. Before and after it only the audio runs.
    makeAudio(join(raw, "ZOOM0001.m4a"), { seconds: 8.5, creationTime: "2026-09-14T08:15:00.000000Z" });
    makeVideo(join(raw, "C0001.MP4"), { seconds: 3, creationTime: "2026-09-14T08:15:02.000000Z" });
    store = ProjectStore.open(":memory:");
    sessionId = store.addSession({ title: "Standbild", date: "2026-09-14" }).id;
    applyImport(store, sessionId, await scanPaths([raw]));
  });
  afterAll(() => {
    store?.close();
    rmSync(folder, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 });
  });

  it("shows one frame per second and stays as long as the audio", { timeout: 120_000 }, async () => {
    // Given: a montage of audio alone, audio with video and audio alone again
    const sessionTranscript = createSessionTranscript(store, sessionId);
    const shots = planShots(sessionTranscript);
    expect(shots.map((shot) => shot.videos.length)).toEqual([0, 1, 0]);
    // Given: every overlay is a grey image, a bit brighter for each second of the time of day
    const getSecond = (plainDateTimeMs: PlainDateTimeMs) => Math.floor(plainDateTimeMs / 1000) % 60;
    const getLevel = (sec: number) => 40 + sec * 20;
    const drawn = new Map<number, Buffer>();
    const renderOverlay: OverlayRenderer = async (_head, shown) =>
      shown.map((frame) => {
        const second = getSecond(frame.plainDateTimeMs);
        if (!drawn.has(second)) drawn.set(second, createGrayPng(folder, getLevel(second)));
        return drawn.get(second)!;
      });
    // When: the montage video is created
    const out = join(folder, "montage.mp4");
    await renderMontage(sessionTranscript, out, {
      workFolder: join(folder, "arbeit"),
      cacheFolder: join(folder, "zwischenspeicher"),
      overlay: renderOverlay,
    });
    // Then: without video one frame per started second, with video 25 per second
    const frames = probeVideoFrames(out);
    const expected = shots.map((shot) =>
      shot.videos.length ? shot.endFrame - shot.startFrame : Math.ceil((shot.endFrame - shot.startFrame) / FPS),
    );
    expect(frames.length).toBe(expected.reduce((frameSum, frameCount) => frameSum + frameCount, 0));
    // Then: every shot begins exactly on the frame at its position, the stills follow at one-second intervals
    let callCount = 0;
    for (const [index, shot] of shots.entries()) {
      for (let frameIndex = 0; frameIndex < expected[index]!; frameIndex++)
        expect(frames[callCount + frameIndex]!.at).toBeCloseTo(
          shot.startFrame / FPS + frameIndex * (shot.videos.length ? 1 / FPS : 1),
          3,
        );
      callCount += expected[index]!;
    }
    // Then: at any time the frame of the right second is shown, with and without video: the brightness rises from
    // second
    // to second by the same step (exactly how bright depends on the color conversion and is not asked here)
    const times = [0.5, 1.5, 2.5, 4.9, 5.5, 7.5, 8.3];
    const seen = times.map((at) => measureBrightnessAt(out, at + 0.001));
    const step = (seen.at(-1)! - seen[0]!) / (Math.floor(times.at(-1)!) - Math.floor(times[0]!));
    expect(step).toBeGreaterThan(10);
    for (const [index, at] of times.entries())
      expect(Math.abs(seen[index]! - (seen[0]! + step * (Math.floor(at) - Math.floor(times[0]!))))).toBeLessThan(4);
    // Then: image and audio end together, so the last still ends with the montage and not after a full second
    const streams = JSON.parse(
      execFileSync("ffprobe", [
        "-v",
        "error",
        "-show_entries",
        "stream=codec_type,duration",
        "-of",
        "json",
        out,
      ]).toString(),
    ) as { streams: { codec_type: string; duration: string }[] };
    const [videoDuration, audioDuration] = ["video", "audio"].map((codecType) =>
      Number(streams.streams.find((stream) => stream.codec_type === codecType)!.duration),
    );
    expect(Math.abs(videoDuration! - audioDuration!)).toBeLessThan(0.08);
    expect(videoDuration!).toBeCloseTo(shots.at(-1)!.endFrame / FPS, 2);
  });
});

/** Start of every frame of the image track, in seconds. */
function probeVideoFrames(file: string): { at: number }[] {
  const out = execFileSync("ffprobe", [
    "-v",
    "error",
    "-select_streams",
    "v:0",
    "-show_entries",
    "packet=pts_time",
    "-of",
    "csv=p=0",
    file,
  ]).toString();
  return out
    .trim()
    .split("\n")
    .map((frameLine) => ({ at: Number(frameLine.split(",")[0]) }))
    .sort((a, b) => a.at - b.at);
}

/** Overlay as a plain grey image; the brightness stands for the second of the time of day. */
function createGrayPng(folder: string, level: number): Buffer {
  const file = join(folder, `grau-${level}.png`);
  const grayHex = level.toString(16).padStart(2, "0").repeat(3);
  execFileSync("ffmpeg", [
    "-v",
    "error",
    "-y",
    "-f",
    "lavfi",
    "-i",
    `color=c=0x${grayHex}:s=1280x720`,
    "-frames:v",
    "1",
    file,
  ]);
  return readFileSync(file);
}

/** Mean brightness of the frame visible at position `at` (seconds). */
function measureBrightnessAt(file: string, at: number): number {
  const raw = execFileSync("ffmpeg", [
    "-v",
    "error",
    "-i",
    file,
    "-vf",
    // Do not seek with -ss: what counts is which frame is shown at this time during playback.
    `trim=end=${at.toFixed(3)},scale=16:16,format=gray`,
    "-f",
    "rawvideo",
    "-",
  ]);
  const last = raw.subarray(raw.length - 256);
  return last.reduce((byteSum, byte) => byteSum + byte, 0) / last.length;
}
