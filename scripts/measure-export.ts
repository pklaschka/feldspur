/**
 * Measurement of exporting (issue #249): a fixed, invented reference session that looks like a real field session
 * (audio recording over the whole time, two Full HD phone videos that overlap for a while, then only audio), and
 * the duration per export step. Rendering uses the ffmpeg in the path, so for real values the bundled one
 * (`node scripts/fetch-ffmpeg.mjs`, then `apps/desktop/vendor/ffmpeg/<platform>` at the front of the path).
 *
 *   vpx --import ./scripts/raw-imports.mjs scripts/measure-export.ts                 20 minutes of montage
 *   MEASUREMENT_MINUTES=60 vpx --import ./scripts/raw-imports.mjs scripts/measure-export.ts
 *   MEASUREMENT_VIDEO_SHARE=15 …                  video runs only 15 % of the time (default 40)
 *   MEASUREMENT_FOLDER=/tmp/measurement …              create material there and keep it (second run is faster)
 *
 * Three runs are measured: without cache (first export), unchanged once more (everything from the
 * cache) and after a small shift of one source (new montage ID). The overlays are drawn here by
 * a simple PNG painter instead of the UI; every second yields a different image, as in the app.
 * Result: a table on stdout, raw data as JSON in `measurement.json` in the working folder.
 */
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, rmSync, statSync, writeFileSync } from "node:fs";
import { availableParallelism, cpus, platform, arch, tmpdir } from "node:os";
import { join } from "node:path";
import { crc32, deflateSync } from "node:zlib";
import { ProjectStore } from "@feldspur/core";
import {
  applyImport,
  createSessionTranscript,
  exportSession,
  scanPaths,
  setLogEnabled,
  setLogSink,
  findVideoEncoder,
  getMontageLayout,
  type OverlayFrame,
  type OverlayHeader,
} from "@feldspur/media";

interface Run {
  name: string;
  totalS: number;
  steps: Record<string, number>;
  sectionsS: number;
  joinS: number;
  computed: number;
  cached: number;
  bytes: number;
  /**
   * Seconds from the start of the montage video until all image segments or all audio tracks are done (as far as
   * logged).
   */
  pictureS: number | null;
  soundS: number | null;
  /** Length of the image track in the finished video and number of its frames, according to ffprobe. */
  videoS: number;
  frames: number;
}

const { width: MONTAGE_WIDTH, height: MONTAGE_HEIGHT } = getMontageLayout();
const minutes = Number(process.env.MEASUREMENT_MINUTES ?? 20);
/** How much of the montage a video runs in, in percent. The rest is only audio. */
const montagePercentWithVideo = Number(process.env.MEASUREMENT_VIDEO_SHARE ?? 40);
const keep = process.env.MEASUREMENT_FOLDER;
const root = keep ?? mkdtempSync(join(tmpdir(), "feldspur-measurement-"));

/** Rows of a PNG (RGBA, one filter byte before each row): that way an image can be packed without copying. */
const PNG_ROW_BYTES = MONTAGE_WIDTH * 4 + 1;

mkdirSync(root, { recursive: true });
const raw = join(root, "roh");

/** What is the same in every overlay: header and footer bar, “text” as blocks. */
const BASE = (() => {
  const rows = Buffer.alloc(PNG_ROW_BYTES * MONTAGE_HEIGHT);
  fillRect(rows, 0, 0, MONTAGE_WIDTH, 52, [28, 20, 14, 240]);
  fillRect(rows, 0, 684, MONTAGE_WIDTH, 36, [28, 20, 14, 240]);
  for (let block = 0; block < 40; block++) fillRect(rows, 300 + block * 22, 20, 16, 12, [201, 183, 162, 255]);
  for (let block = 0; block < 30; block++) fillRect(rows, 52 + block * 30, 696, 22, 10, [245, 236, 223, 255]);
  return rows;
})();

await main();

async function main() {
  makeMaterial();
  const store = ProjectStore.open(":memory:");
  const sessionId = store.addSession({ title: "Messung", date: "2026-09-14" }).id;
  applyImport(store, sessionId, await scanPaths([raw]));
  const plan = createSessionTranscript(store, sessionId);
  console.error(
    `Montage ${(plan.plan.durationMs / 60000).toFixed(1)} min, sources on the timeline: ${plan.resolvedTimeline.placements.size}`,
  );
  const cacheFolder = join(root, "zwischenspeicher");
  rmSync(cacheFolder, { recursive: true, force: true });
  const videoEncoder = await findVideoEncoder();
  const runs: Run[] = [];
  runs.push(await run("first export", store, sessionId, cacheFolder));
  runs.push(await run("unchanged", store, sessionId, cacheFolder));
  // Shift video B by 40 ms (as after a new anchor computation): the montage ID changes, nothing else.
  const videoB = store.listSources(sessionId).find((source) => source.fileName === "VID_B001.mp4")!;
  const placementB = createSessionTranscript(store, sessionId).resolvedTimeline.placements.get(videoB.id)!;
  store.addEvidence({
    sourceId: videoB.id,
    evidenceKind: "manual",
    clock: "reference",
    atMediaMs: 0,
    plainDateTimeMs: placementB.startPlainDateTimeMs + 40,
    uncertaintyMs: 0,
    detail: "measurement: 40 ms later",
  });
  runs.push(await run("40 ms verschoben", store, sessionId, cacheFolder));

  const info = {
    platform: `${platform()}-${arch()}`,
    cpu: cpus()[0]?.model ?? "?",
    cores: availableParallelism(),
    encoder: videoEncoder.join(" "),
    ffmpeg: execFileSync("ffmpeg", ["-version"], { encoding: "utf8" }).split("\n")[0],
    minutes,
    videoShare: montagePercentWithVideo,
    runs,
  };
  writeFileSync(join(root, "measurement.json"), JSON.stringify(info, null, 2));
  const formatSeconds = (seconds: number) => `${seconds.toFixed(1).replace(".", ",")} s`;
  console.log(`\n## Export measurement, ${info.platform}, ${info.cores} cores (${info.cpu})`);
  console.log(
    `Encoder: \`${info.encoder}\`, ${info.ffmpeg}, montage ${minutes} min, of which ${montagePercentWithVideo} % with video\n`,
  );
  const formatOptionalSeconds = (seconds: number | null) => (seconds === null ? "–" : formatSeconds(seconds));
  console.log(
    "| Run | total | image and audio | of which image | of which audio | joining | rendered/taken over | loudness | checksums | size | image track |",
  );
  console.log("|---|---|---|---|---|---|---|---|---|---|---|");
  for (const measuredRun of runs)
    console.log(
      `| ${measuredRun.name} | ${formatSeconds(measuredRun.totalS)} | ${formatSeconds(measuredRun.sectionsS)} | ${formatOptionalSeconds(measuredRun.pictureS)} | ${formatOptionalSeconds(measuredRun.soundS)} | ${formatSeconds(measuredRun.joinS)} | ${measuredRun.computed}/${measuredRun.cached} | ${formatSeconds(measuredRun.steps["Lautstärke messen"] ?? 0)} | ${formatSeconds(measuredRun.steps["Prüfsummen"] ?? 0)} | ${(measuredRun.bytes / 1e6).toFixed(1)} MB | ${measuredRun.videoS.toFixed(2).replace(".", ",")} s, ${measuredRun.frames} frames |`,
    );
  store.close();
  if (!keep) rmSync(root, { recursive: true, force: true });
}

/**
 * Reference session of `minutes` length: audio throughout. The videos are at the start, in a section of the video share
 * of that length: video A runs its first three quarters, video B from the middle to the end, so for one quarter both
 * run. After that only the audio runs, as on a field day on which the camera only runs at times.
 */
function makeMaterial() {
  const done = join(raw, `.done-${minutes}-${montagePercentWithVideo}`);
  if (existsSync(done)) return;
  rmSync(raw, { recursive: true, force: true });
  mkdirSync(join(raw, "Zoom"), { recursive: true });
  mkdirSync(join(raw, "HandyA"), { recursive: true });
  mkdirSync(join(raw, "HandyB"), { recursive: true });
  const durationS = minutes * 60;
  const startInstant = Temporal.Instant.from("2026-09-14T08:00:00Z");
  const toIsoTime = (seconds: number) =>
    startInstant.add({ milliseconds: seconds * 1000 }).toString({ fractionalSecondDigits: 6 });
  const started = performance.now();
  // Audio: room noise and a tone every few seconds, stereo 48 kHz like a field recorder.
  runFFmpeg(
    "-f",
    "lavfi",
    "-i",
    `aevalsrc=exprs='0.01*(random(0)-0.5)+lt(mod(t,7),3)*0.2*sin(2*PI*220*t)|0.01*(random(1)-0.5)+lt(mod(t,5),2)*0.2*sin(2*PI*330*t)':s=48000:d=${durationS}`,
    "-c:a",
    "pcm_s16le",
    // Field recorders write local time into the BWF header; 10:00 summer time is 08:00 UTC.
    "-metadata",
    "origination_date=2026-09-14",
    "-metadata",
    "origination_time=10:00:00",
    "-write_bext",
    "1",
    join(raw, "Zoom", "ZOOM0001.WAV"),
  );
  const createTestVideo = (file: string, from: number, to: number, hue: number) =>
    runFFmpeg(
      "-f",
      "lavfi",
      "-i",
      `testsrc2=size=1920x1080:rate=30:duration=${to - from},hue=h=${hue},noise=alls=12:allf=t`,
      "-f",
      "lavfi",
      "-i",
      `sine=frequency=${440 + hue}:sample_rate=48000:duration=${to - from}`,
      ...getSourceEncoder(),
      "-g",
      "30",
      "-c:a",
      "aac",
      "-shortest",
      "-metadata",
      `creation_time=${toIsoTime(from)}`,
      file,
    );
  const videoSectionS = Math.round((durationS * montagePercentWithVideo) / 100);
  createTestVideo(join(raw, "HandyA", "VID_A001.mp4"), 0, 0.75 * videoSectionS, 0);
  createTestVideo(join(raw, "HandyB", "VID_B001.mp4"), 0.5 * videoSectionS, videoSectionS, 120);
  writeFileSync(done, "");
  console.error(`Material erzeugt in ${((performance.now() - started) / 1000).toFixed(1)} s`);
}

function runFFmpeg(...args: string[]) {
  return execFileSync("ffmpeg", ["-v", "error", "-y", ...args], { stdio: "inherit" });
}

/** H.264 encoder for the invented material: like a phone, about 12 Mbit/s. */
function getSourceEncoder(): string[] {
  const list = execFileSync("ffmpeg", ["-hide_banner", "-encoders"], { encoding: "utf8" });
  const hasEncoder = (encoderName: string) => new RegExp(`^\\s*V\\S*\\s+${encoderName}\\s`, "m").test(list);
  if (hasEncoder("libx264")) return ["-c:v", "libx264", "-preset", "veryfast", "-b:v", "12M"];
  if (hasEncoder("h264_videotoolbox")) return ["-c:v", "h264_videotoolbox", "-b:v", "12M"];
  if (hasEncoder("libopenh264")) return ["-c:v", "libopenh264", "-b:v", "12M"];
  return ["-c:v", "h264_mf", "-b:v", "12M"];
}

async function run(name: string, store: ProjectStore, sessionId: string, cacheFolder: string): Promise<Run> {
  const out = join(root, "ausgabe");
  rmSync(out, { recursive: true, force: true });
  const firstAt = new Map<string, number>();
  const lastAt = new Map<string, number>();
  let computed = 0;
  let cached = 0;
  let joinAt = 0;
  let pictureAt = 0;
  let soundAt = 0;
  setLogEnabled(true);
  const previousLogSink = setLogSink((line) => {
    // The lines of the montage log (`packages/media/src/montage/montage-video.ts`).
    if (/segment .* is being rendered/.test(line)) computed++;
    if (/segment .* from the cache/.test(line)) cached++;
    if (/joins \d+ segments/.test(line)) joinAt = performance.now();
    if (/segments done after/.test(line)) pictureAt = performance.now();
    if (/audio done after/.test(line)) soundAt = performance.now();
    if (process.env.MEASUREMENT_LOG) process.stderr.write(`${line}\n`);
  });
  const started = performance.now();
  const exportResult = await exportSession(store, sessionId, out, {
    overlay: renderOverlay,
    cacheFolder,
    deviceTracks: true,
    viewer: true,
    manifest: true,
    readme: true,
    onProgress: (step) => {
      const now = performance.now();
      if (!firstAt.has(step)) firstAt.set(step, now);
      lastAt.set(step, now);
    },
  });
  const ended = performance.now();
  setLogSink(previousLogSink);
  // Step until the start of the next one (the UI shows the same sequence).
  const order = [...firstAt.entries()].sort((a, b) => a[1] - b[1]);
  const steps: Record<string, number> = {};
  for (const [stepIndex, [step, at]] of order.entries()) {
    const next = order[stepIndex + 1]?.[1] ?? ended;
    steps[step] = (next - at) / 1000;
  }
  const montageStart = firstAt.get("Montagevideo") ?? started;
  const mp4 = exportResult.files.find((file) => file.endsWith(".mp4"))!;
  return {
    name,
    totalS: (ended - started) / 1000,
    steps,
    sectionsS: ((joinAt || ended) - montageStart) / 1000,
    joinS: joinAt ? ((firstAt.get("Einsatztranskript") ?? ended) - joinAt) / 1000 : 0,
    computed,
    cached,
    bytes: statSync(join(out, mp4)).size,
    pictureS: pictureAt ? (pictureAt - montageStart) / 1000 : null,
    soundS: soundAt ? (soundAt - montageStart) / 1000 : null,
    ...probeVideoStream(join(out, mp4)),
  };
}

async function renderOverlay(_header: OverlayHeader, frames: OverlayFrame[]): Promise<Buffer[]> {
  const out: Buffer[] = [];
  for (const frame of frames) {
    out.push(encodeOverlayPng(frame));
    await new Promise((resolve) => setImmediate(resolve));
  }
  return out;
}

/**
 * Overlay roughly as in the app, as PNG: the “digits” of the time of day change every second, plus one label per video
 * cell.
 * Costs a few milliseconds per image, about as much as drawing in the UI (around 5 ms there).
 */
function encodeOverlayPng(frame: OverlayFrame): Buffer {
  const rows = Buffer.from(BASE);
  const digits = String(Math.floor(frame.plainDateTimeMs / 1000)).padStart(6, "0");
  for (const [digitIndex, digit] of [...digits].entries())
    for (let segment = 0; segment < 7; segment++)
      if ((Number(digit) + segment * 3) % 5 < 3)
        fillRect(
          rows,
          16 + digitIndex * 20 + (segment % 2) * 8,
          10 + Math.floor(segment / 2) * 9,
          7,
          7,
          [245, 236, 223, 255],
        );
  for (const tileIndex of frame.tiles.keys()) fillRect(rows, 10 + tileIndex * 640, 640, 420, 26, [28, 20, 14, 240]);
  const createPngChunk = (type: string, data: Buffer) => {
    const head = Buffer.alloc(8);
    head.writeUInt32BE(data.length);
    head.write(type, 4, "ascii");
    const tail = Buffer.alloc(4);
    tail.writeUInt32BE(crc32(data, crc32(head.subarray(4))));
    return Buffer.concat([head, data, tail]);
  };
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(MONTAGE_WIDTH, 0);
  ihdr.writeUInt32BE(MONTAGE_HEIGHT, 4);
  ihdr.writeUInt8(8, 8);
  ihdr.writeUInt8(6, 9);
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    createPngChunk("IHDR", ihdr),
    createPngChunk("IDAT", deflateSync(rows, { level: 1 })),
    createPngChunk("IEND", Buffer.alloc(0)),
  ]);
}

/** Paint a rectangle into the PNG rows. */
function fillRect(
  rows: Buffer,
  left: number,
  top: number,
  width: number,
  height: number,
  rgba: readonly [number, number, number, number],
) {
  for (let pixelY = top; pixelY < Math.min(MONTAGE_HEIGHT, top + height); pixelY++)
    for (let pixelX = left; pixelX < Math.min(MONTAGE_WIDTH, left + width); pixelX++)
      rows.set(rgba, pixelY * PNG_ROW_BYTES + 1 + pixelX * 4);
}

/**
 * Length and frame count of the image track: the audio only fits if the image track is exactly as long as the montage.
 */
function probeVideoStream(file: string): { videoS: number; frames: number } {
  const out = execFileSync(
    "ffprobe",
    ["-v", "error", "-select_streams", "v:0", "-show_entries", "stream=duration,nb_frames", "-of", "csv=p=0", file],
    { encoding: "utf8" },
  );
  const [duration, frames] = out.trim().split(",");
  return { videoS: Number(duration), frames: Number(frames) };
}
