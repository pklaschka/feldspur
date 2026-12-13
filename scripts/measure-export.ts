/**
 * Measurement of exporting (issue #249): a fixed, invented reference session that looks like a real field session
 * (audio recording over the whole time, two Full HD phone videos that overlap for a while, then only audio), and
 * the duration per export step. Rendering uses the ffmpeg in the path, so for real values the bundled one
 * (`node scripts/fetch-ffmpeg.mjs`, then `apps/desktop/vendor/ffmpeg/<platform>` at the front of the path).
 *
 *   vpx scripts/measure-export.ts                 20 minutes of montage
 *   MEASUREMENT_MINUTES=60 vpx scripts/measure-export.ts
 *   MEASUREMENT_VIDEO_SHARE=15 …                  video runs only 15 % of the time (default 40)
 *   MEASUREMENT_DIR=/tmp/measurement …              create material there and keep it (second run is faster)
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
  type OverlayRenderer,
} from "@feldspur/media";

const { width: W, height: H } = getMontageLayout();
const minutes = Number(process.env.MEASUREMENT_MINUTES ?? 20);
/** Share of the montage in which a video runs, in percent. The rest is only audio. */
const videoShare = Number(process.env.MEASUREMENT_VIDEO_SHARE ?? 40);
const keep = process.env.MEASUREMENT_DIR;
const root = keep ?? mkdtempSync(join(tmpdir(), "feldspur-measurement-"));
mkdirSync(root, { recursive: true });
const raw = join(root, "roh");

const runFFmpeg = (...args: string[]) => execFileSync("ffmpeg", ["-v", "error", "-y", ...args], { stdio: "inherit" });

/** H.264 encoder for the invented material: like a phone, about 12 Mbit/s. */
function getSourceEncoder(): string[] {
  const list = execFileSync("ffmpeg", ["-hide_banner", "-encoders"], { encoding: "utf8" });
  const has = (n: string) => new RegExp(`^\\s*V\\S*\\s+${n}\\s`, "m").test(list);
  if (has("libx264")) return ["-c:v", "libx264", "-preset", "veryfast", "-b:v", "12M"];
  if (has("h264_videotoolbox")) return ["-c:v", "h264_videotoolbox", "-b:v", "12M"];
  if (has("libopenh264")) return ["-c:v", "libopenh264", "-b:v", "12M"];
  return ["-c:v", "h264_mf", "-b:v", "12M"];
}

/**
 * Reference session of length L: audio from 0 to L. The videos lie at the start, in a section of length V
 * (V = L × video share): video A runs its first three quarters, video B from the middle to the end, so for one quarter
 * both run. After that only the audio runs, as on a field day on which the camera only runs at times.
 */
function makeMaterial() {
  const done = join(raw, `.fertig-${minutes}-${videoShare}`);
  if (existsSync(done)) return;
  rmSync(raw, { recursive: true, force: true });
  mkdirSync(join(raw, "Zoom"), { recursive: true });
  mkdirSync(join(raw, "HandyA"), { recursive: true });
  mkdirSync(join(raw, "HandyB"), { recursive: true });
  const L = minutes * 60;
  const startInstant = Temporal.Instant.from("2026-09-14T08:00:00Z");
  const toIsoTime = (seconds: number) =>
    startInstant.add({ milliseconds: seconds * 1000 }).toString({ fractionalSecondDigits: 6 });
  const started = performance.now();
  // Audio: room noise and a tone every few seconds, stereo 48 kHz like a field recorder.
  runFFmpeg(
    "-f",
    "lavfi",
    "-i",
    `aevalsrc=exprs='0.01*(random(0)-0.5)+lt(mod(t,7),3)*0.2*sin(2*PI*220*t)|0.01*(random(1)-0.5)+lt(mod(t,5),2)*0.2*sin(2*PI*330*t)':s=48000:d=${L}`,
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
  const V = Math.round((L * videoShare) / 100);
  createTestVideo(join(raw, "HandyA", "VID_A001.mp4"), 0, 0.75 * V, 0);
  createTestVideo(join(raw, "HandyB", "VID_B001.mp4"), 0.5 * V, V, 120);
  writeFileSync(done, "");
  console.error(`Material erzeugt in ${((performance.now() - started) / 1000).toFixed(1)} s`);
}

/** Rows of a PNG (RGBA, one filter byte before each row): that way an image can be packed without copying. */
const ROW = W * 4 + 1;

/** Paint a rectangle into the PNG rows. */
function fillRect(
  rows: Buffer,
  x0: number,
  y0: number,
  w: number,
  h: number,
  c: readonly [number, number, number, number],
) {
  for (let y = y0; y < Math.min(H, y0 + h); y++)
    for (let x = x0; x < Math.min(W, x0 + w); x++) rows.set(c, y * ROW + 1 + x * 4);
}

/** What is the same in every overlay: header and footer bar, “text” as blocks. */
const BASE = (() => {
  const rows = Buffer.alloc(ROW * H);
  fillRect(rows, 0, 0, W, 52, [28, 20, 14, 240]);
  fillRect(rows, 0, 684, W, 36, [28, 20, 14, 240]);
  for (let k = 0; k < 40; k++) fillRect(rows, 300 + k * 22, 20, 16, 12, [201, 183, 162, 255]);
  for (let k = 0; k < 30; k++) fillRect(rows, 52 + k * 30, 696, 22, 10, [245, 236, 223, 255]);
  return rows;
})();

/**
 * Overlay roughly as in the app, as PNG: the “digits” of the time of day change every second, plus one label per video
 * cell.
 * Costs a few milliseconds per image, about as much as drawing in the UI (around 5 ms there).
 */
function encodeOverlayPng(f: OverlayFrame): Buffer {
  const rows = Buffer.from(BASE);
  const digits = String(Math.floor(f.plainDateTimeMs / 1000)).padStart(6, "0");
  for (const [i, d] of [...digits].entries())
    for (let k = 0; k < 7; k++)
      if ((Number(d) + k * 3) % 5 < 3)
        fillRect(rows, 16 + i * 20 + (k % 2) * 8, 10 + Math.floor(k / 2) * 9, 7, 7, [245, 236, 223, 255]);
  for (const t of f.tiles.keys()) fillRect(rows, 10 + t * 640, 640, 420, 26, [28, 20, 14, 240]);
  const createPngChunk = (type: string, data: Buffer) => {
    const head = Buffer.alloc(8);
    head.writeUInt32BE(data.length);
    head.write(type, 4, "ascii");
    const tail = Buffer.alloc(4);
    tail.writeUInt32BE(crc32(data, crc32(head.subarray(4))));
    return Buffer.concat([head, data, tail]);
  };
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(W, 0);
  ihdr.writeUInt32BE(H, 4);
  ihdr.writeUInt8(8, 8);
  ihdr.writeUInt8(6, 9);
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    createPngChunk("IHDR", ihdr),
    createPngChunk("IDAT", deflateSync(rows, { level: 1 })),
    createPngChunk("IEND", Buffer.alloc(0)),
  ]);
}

const renderOverlay: OverlayRenderer = async (_head, frames) => {
  const out: Buffer[] = [];
  for (const f of frames) {
    out.push(encodeOverlayPng(f));
    await new Promise((r) => setImmediate(r));
  }
  return out;
};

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

async function run(name: string, store: ProjectStore, sessionId: string, cacheDir: string): Promise<Run> {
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
  const prev = setLogSink((line) => {
    if (/Abschnitt .* wird gerechnet/.test(line)) computed++;
    if (/Abschnitt .* aus dem Zwischenspeicher/.test(line)) cached++;
    if (/setzt \d+ Abschnitte/.test(line)) joinAt = performance.now();
    if (/Abschnitte fertig nach/.test(line)) pictureAt = performance.now();
    if (/Ton fertig nach/.test(line)) soundAt = performance.now();
    if (process.env.MEASUREMENT_LOG) process.stderr.write(`${line}\n`);
  });
  const started = performance.now();
  const r = await exportSession(store, sessionId, out, {
    overlay: renderOverlay,
    cacheDir,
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
  setLogSink(prev);
  // Step until the start of the next one (the UI shows the same sequence).
  const order = [...firstAt.entries()].sort((a, b) => a[1] - b[1]);
  const steps: Record<string, number> = {};
  for (const [k, [step, at]] of order.entries()) {
    const next = order[k + 1]?.[1] ?? ended;
    steps[step] = (next - at) / 1000;
  }
  const montageStart = firstAt.get("Montagevideo") ?? started;
  const mp4 = r.files.find((f) => f.endsWith(".mp4"))!;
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

async function main() {
  makeMaterial();
  const store = ProjectStore.open(":memory:");
  const sessionId = store.addSession({ title: "Messung", date: "2026-09-14" }).id;
  applyImport(store, sessionId, await scanPaths([raw]));
  const plan = createSessionTranscript(store, sessionId);
  console.error(
    `Montage ${(plan.plan.durationMs / 60000).toFixed(1)} min, sources on the timeline: ${plan.resolvedTimeline.placements.size}`,
  );
  const cacheDir = join(root, "zwischenspeicher");
  rmSync(cacheDir, { recursive: true, force: true });
  const enc = await findVideoEncoder();
  const runs: Run[] = [];
  runs.push(await run("first export", store, sessionId, cacheDir));
  runs.push(await run("unchanged", store, sessionId, cacheDir));
  // Shift video B by 40 ms (as after a new anchor computation): the montage ID changes, nothing else.
  const b = store.listSources(sessionId).find((s) => s.fileName === "VID_B001.mp4")!;
  const what = createSessionTranscript(store, sessionId).resolvedTimeline.placements.get(b.id)!;
  store.addEvidence({
    sourceId: b.id,
    kind: "manual",
    clock: "true",
    atMediaMs: 0,
    plainDateTimeMs: what.startPlainDateTimeMs + 40,
    uncertaintyMs: 0,
    detail: "measurement: 40 ms later",
  });
  runs.push(await run("40 ms verschoben", store, sessionId, cacheDir));

  const info = {
    platform: `${platform()}-${arch()}`,
    cpu: cpus()[0]?.model ?? "?",
    cores: availableParallelism(),
    encoder: enc.join(" "),
    ffmpeg: execFileSync("ffmpeg", ["-version"], { encoding: "utf8" }).split("\n")[0],
    minutes,
    videoShare,
    runs,
  };
  writeFileSync(join(root, "measurement.json"), JSON.stringify(info, null, 2));
  const formatSeconds = (x: number) => `${x.toFixed(1).replace(".", ",")} s`;
  console.log(`\n## Export measurement, ${info.platform}, ${info.cores} cores (${info.cpu})`);
  console.log(
    `Encoder: \`${info.encoder}\`, ${info.ffmpeg}, montage ${minutes} min, of which ${videoShare} % with video\n`,
  );
  const formatOptionalSeconds = (x: number | null) => (x === null ? "–" : formatSeconds(x));
  console.log(
    "| Run | total | image and audio | of which image | of which audio | joining | rendered/taken over | loudness | checksums | size | image track |",
  );
  console.log("|---|---|---|---|---|---|---|---|---|---|---|");
  for (const r of runs)
    console.log(
      `| ${r.name} | ${formatSeconds(r.totalS)} | ${formatSeconds(r.sectionsS)} | ${formatOptionalSeconds(r.pictureS)} | ${formatOptionalSeconds(r.soundS)} | ${formatSeconds(r.joinS)} | ${r.computed}/${r.cached} | ${formatSeconds(r.steps["Lautstärke messen"] ?? 0)} | ${formatSeconds(r.steps["Prüfsummen"] ?? 0)} | ${(r.bytes / 1e6).toFixed(1)} MB | ${r.videoS.toFixed(2).replace(".", ",")} s, ${r.frames} frames |`,
    );
  store.close();
  if (!keep) rmSync(root, { recursive: true, force: true });
}

await main();
