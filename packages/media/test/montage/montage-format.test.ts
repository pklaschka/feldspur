/**
 * Montage video in selectable resolution, frame rate and quality (`MontageFormat` in `packages/media/src/montage/layout.shared.ts`):
 * size and frame timing of the file, overlays in matching size, audio and image the same length, cache per format.
 */
import { estimateMontageBytes } from "../../src/montage/montage-size.ts";
import { planShots } from "../../src/montage/montage-shots.ts";
import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { ProjectStore } from "@feldspur/core";
import { afterAll, beforeAll, describe, expect, it } from "vite-plus/test";
import { applyImport, scanPaths } from "../../src/import/import.ts";
import type { MontageQuality } from "../../src/montage/layout.shared.ts";
import { renderMontage, type OverlayRenderer } from "../../src/montage/montage-video.ts";
import { createSessionTranscript } from "../../src/session-transcript/session-transcript.ts";
import { hasFFmpeg, makeAudio, makeVideo } from "../fixtures.ts";
import { getMontageLayout, type MontageFormat } from "../../src/montage/layout.shared.ts";
import type { SessionTranscript } from "../../src/session-transcript/session-transcript-model.shared.ts";

describe.skipIf(!hasFFmpeg())("Montage video in another resolution and frame rate", () => {
  let folder: string;
  let store: ProjectStore;
  let sessionTranscript: SessionTranscript;

  beforeAll(async () => {
    folder = mkdtempSync(join(tmpdir(), "feldspur-montage-format-"));
    const raw = join(folder, "roh");
    mkdirSync(raw);
    // 5.5 s of audio; 2 s of video in the middle. Before and after it only the audio runs.
    makeAudio(join(raw, "ZOOM0001.m4a"), { seconds: 5.5, creationTime: "2026-09-14T08:15:00.000000Z" });
    makeVideo(join(raw, "C0001.MP4"), { seconds: 2, creationTime: "2026-09-14T08:15:01.700000Z" });
    store = ProjectStore.open(":memory:");
    const sessionId = store.addSession({ title: "Format", date: "2026-09-14" }).id;
    applyImport(store, sessionId, await scanPaths([raw]));
    sessionTranscript = createSessionTranscript(store, sessionId);
  });
  afterAll(() => {
    store?.close();
    rmSync(folder, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 });
  });

  it.each`
    width   | height  | frames
    ${640}  | ${360}  | ${10}
    ${960}  | ${540}  | ${15}
    ${1920} | ${1080} | ${30}
  `(
    "$width × $height at $frames frames per second: file, overlays and frame timing fit",
    { timeout: 120_000 },
    async ({ width, height, frames }: { width: number; height: number; frames: number }) => {
      // Given: the project exports in this format
      const format: MontageFormat = { height, fps: frames, quality: "balanced" };
      const shots = planShots(sessionTranscript, frames);
      expect(shots.map((shot) => shot.videos.length)).toEqual([0, 1, 0]);
      const asked: MontageFormat[] = [];
      const renderOverlay: OverlayRenderer = async (_head, frames, format) => {
        asked.push(format);
        const { width, height } = getMontageLayout(format);
        return frames.map(() => createTransparentPng(folder, width, height));
      };
      // When: the montage video is created
      const out = join(folder, `montage-${height}p${frames}.mp4`);
      await renderMontage(sessionTranscript, out, {
        workFolder: join(folder, `arbeit-${height}`),
        cacheFolder: join(folder, `zwischenspeicher-${height}`),
        overlay: renderOverlay,
        format,
      });
      const probed = probe(out);
      // Then: the file has the chosen size, and the overlays were drawn in exactly this format
      expect([probed.width, probed.height]).toEqual([width, height]);
      expect(asked.length).toBeGreaterThan(0);
      expect(asked.every((askedFormat) => askedFormat.height === height && askedFormat.fps === frames)).toBe(true);
      // Then: with video as many frames per second as chosen, without video one per started second
      const expected = shots.map((shot) =>
        shot.videos.length ? shot.endFrame - shot.startFrame : Math.ceil((shot.endFrame - shot.startFrame) / frames),
      );
      expect(probed.frames.length).toBe(expected.reduce((frameSum, frameCount) => frameSum + frameCount, 0));
      let callCount = 0;
      for (const [index, shot] of shots.entries()) {
        for (let frameIndex = 0; frameIndex < expected[index]!; frameIndex++)
          expect(probed.frames[callCount + frameIndex]!).toBeCloseTo(
            shot.startFrame / frames + frameIndex * (shot.videos.length ? 1 / frames : 1),
            2,
          );
        callCount += expected[index]!;
      }
      // Then: image and audio end together, with the montage, with every ffmpeg version (also where libx264 puts the
      // DTS one frame
      // before the PTS and the first segment has only one still)
      expect(Math.abs(probed.video - probed.audio)).toBeLessThan(0.02);
      expect(probed.video).toBeCloseTo(shots.at(-1)!.endFrame / frames, 2);
    },
  );

  it(
    "another format renders the segments anew instead of taking over those of the default format",
    { timeout: 120_000 },
    async () => {
      // Given: the same session was already exported in 1280 × 720
      const cacheFolder = join(folder, "zwischenspeicher-gemeinsam");
      await renderMontage(sessionTranscript, join(folder, "standard.mp4"), {
        workFolder: join(folder, "a1"),
        cacheFolder,
      });
      const before = readdirSync(cacheFolder).filter((fileName) => !fileName.startsWith("audio-"));
      // When: it is then exported in 640 × 360 at 25 frames/s (same frame boundaries, different size)
      const out = join(folder, "klein.mp4");
      await renderMontage(sessionTranscript, out, {
        workFolder: join(folder, "a2"),
        cacheFolder,
        format: { height: 360, fps: 25, quality: "balanced" },
      });
      // Then: the video has the new size, and none of the old segments was taken over
      expect([probe(out).width, probe(out).height]).toEqual([640, 360]);
      const after = readdirSync(cacheFolder).filter((fileName) => !fileName.startsWith("audio-"));
      expect(after.some((fileName) => before.includes(fileName))).toBe(false);
    },
  );

  it(
    "another quality renders the segments anew, and only a whole rendering is a measure of its duration",
    { timeout: 120_000 },
    async () => {
      // Given: the session was exported in low quality
      const cacheFolder = join(folder, "zwischenspeicher-qualitaet");
      const renderInQuality = (quality: MontageQuality) =>
        renderMontage(sessionTranscript, join(folder, `${quality}.mp4`), {
          workFolder: join(folder, `arbeit-${quality}`),
          cacheFolder,
          format: { height: 360, fps: 10, quality },
        });
      const getSegmentNames = () => readdirSync(cacheFolder).filter((fileName) => !fileName.startsWith("audio-"));
      const firstResult = await renderInQuality("small");
      const smallSegmentNames = getSegmentNames();
      // Then: everything was rendered, so its duration is known
      expect(firstResult.renderDurationMs).toBeGreaterThan(0);
      // When: the same again, then everything comes from the cache and says nothing about the duration
      expect((await renderInQuality("small")).renderDurationMs).toBeNull();
      expect(getSegmentNames()).toEqual(smallSegmentNames);
      // When: in high quality, then no segment of the low quality was taken over, but the audio was
      expect((await renderInQuality("high")).renderDurationMs).toBeNull();
      expect(getSegmentNames().some((fileName) => smallSegmentNames.includes(fileName))).toBe(false);
      // And: the picture in high quality takes more space
      expect(statSync(join(folder, "high.mp4")).size).toBeGreaterThan(statSync(join(folder, "small.mp4")).size);
    },
  );

  it("estimates smaller formats smaller and larger ones larger", () => {
    const estimateSize = (height: number, fps: number) =>
      estimateMontageBytes(sessionTranscript, { height, fps, quality: "balanced" }).video;
    expect(estimateSize(360, 10)).toBeLessThan(estimateSize(540, 15));
    expect(estimateSize(540, 15)).toBeLessThan(estimateSize(720, 25));
    expect(estimateSize(720, 25)).toBeLessThan(estimateSize(1080, 30));
  });
});

/** Image track and audio track: dimensions, length and the start of every frame in seconds. */
function probe(file: string) {
  const probeJson = (args: string[]) =>
    JSON.parse(execFileSync("ffprobe", ["-v", "error", ...args, "-of", "json", file]).toString());
  const { streams } = probeJson(["-show_entries", "stream=codec_type,width,height,duration"]) as {
    streams: { codec_type: string; width?: number; height?: number; duration: string }[];
  };
  const videoStream = streams.find((stream) => stream.codec_type === "video")!;
  const audioStream = streams.find((stream) => stream.codec_type === "audio")!;
  const { packets } = probeJson(["-select_streams", "v:0", "-show_entries", "packet=pts_time"]) as {
    packets: { pts_time: string }[];
  };
  return {
    width: videoStream.width,
    height: videoStream.height,
    video: Number(videoStream.duration),
    audio: Number(audioStream.duration),
    frames: packets.map((packet) => Number(packet.pts_time)).sort((a, b) => a - b),
  };
}

/** Overlay as a transparent PNG in the requested size; remembers which formats were requested. */
function createTransparentPng(folder: string, width: number, height: number): Buffer {
  const file = join(folder, `leer-${width}x${height}.png`);
  execFileSync("ffmpeg", [
    "-v",
    "error",
    "-y",
    "-f",
    "lavfi",
    "-i",
    `color=c=black@0:s=${width}x${height},format=rgba`,
    "-frames:v",
    "1",
    file,
  ]);
  return readFileSync(file);
}
