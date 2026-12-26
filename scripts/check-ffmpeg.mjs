/**
 * Checks whether an ffmpeg can do everything Feldspur needs when collecting and exporting.
 * Runs after fetching or building (scripts/fetch-ffmpeg.mjs) and in the package workflow, even
 * when ffmpeg comes from the cache. That way a build without PNG decoder (e.g. because zlib
 * is missing) is noticed already when packaging and not only at the first export.
 *
 *   node scripts/check-ffmpeg.mjs <path/to/ffmpeg>
 */
import { execFileSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

/** What the app calls (packages/media/src: montage-video, stills, audio, waveform, …). */
export const REQUIRED = {
  // png: overlays in the montage video; jpeg/png/tiff/webp/bmp/gif: photos and diary pages.
  decoders: ["png", "mjpeg", "tiff", "webp", "bmp", "gif", "h264", "aac", "mp3", "pcm_s16le"],
  // mjpeg: stills for the session transcript; mpeg4: fallback if no H.264 encoder is there.
  encoders: ["mjpeg", "aac", "pcm_s16le", "mpeg4"],
  // lavfi (colour fill, silence) is an input device: from ffmpeg 8 it is no longer in -demuxers, the test run checks
  // it.
  demuxers: ["image2", "concat", "mov", "wav", "mp3"],
  muxers: ["mp4", "f32le", "wav", "image2"],
  filters: [
    "overlay",
    "scale",
    "fps",
    "crop",
    "setsar",
    "null",
    "format",
    "color",
    "trim",
    "amix",
    "aresample",
    "atrim",
    "aformat",
    "volume",
    "anullsrc",
  ],
};

/** 2×2 pixels, semi-transparent, like the overlays from the renderer (RGBA, deflate). */
const PNG_BASE64 =
  "iVBORw0KGgoAAAANSUhEUgAAAAIAAAACCAYAAABytg0kAAAAEUlEQVR4nGP4//9/AwgzwBgAgKAN9bWuqBwAAAAASUVORK5CYII=";

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const ffmpeg = process.argv[2] ?? "ffmpeg";
  const problems = checkFFmpeg(ffmpeg);
  if (problems.length) {
    console.error(`${ffmpeg} cannot do everything Feldspur needs:\n- ${problems.join("\n- ")}`);
    process.exit(1);
  }
  console.log(`${ffmpeg}: all components for collecting and exporting present`);
}

/**
 * Checks ffmpeg in two stages: first the lists, then a real run as in the export
 * (PNG sequence as overlay over a colour fill, PNG as JPEG still).
 */
export function checkFFmpeg(ffmpeg) {
  const list = (flag) => parseList(execFileSync(ffmpeg, ["-hide_banner", flag], { encoding: "utf8" }));
  const lists = {
    decoders: list("-decoders"),
    encoders: list("-encoders"),
    demuxers: list("-demuxers"),
    muxers: list("-muxers"),
    filters: list("-filters"),
  };
  const gone = missing(lists);
  const problems = Object.entries(gone).map(([kind, names]) => `${kind}: ${names.join(", ")}`);
  if (problems.length) return problems;

  const folder = mkdtempSync(join(tmpdir(), "feldspur-ffcheck-"));
  try {
    const png = Buffer.from(PNG_BASE64, "base64");
    writeFileSync(join(folder, "o00000.png"), png);
    writeFileSync(join(folder, "o00001.png"), png);
    const run = (args) => {
      try {
        execFileSync(ffmpeg, ["-hide_banner", "-loglevel", "error", "-y", ...args], { stdio: "pipe" });
      } catch (error) {
        problems.push(`ffmpeg ${args.join(" ")}\n${String(error.stderr ?? error.message).trim()}`);
      }
    };
    run([
      "-f",
      "lavfi",
      "-i",
      "color=c=0x10171b:s=64x36:r=1:d=2",
      "-framerate",
      "1",
      "-i",
      join(folder, "o%05d.png"),
      "-filter_complex",
      "[1:v]null[o1];[0:v][o1]overlay=0:0:eof_action=repeat[out]",
      "-map",
      "[out]",
      "-c:v",
      "mpeg4",
      join(folder, "einblendung.mp4"),
    ]);
    run([
      "-i",
      join(folder, "o00000.png"),
      "-vf",
      "scale='min(1000,iw)':-2",
      "-frames:v",
      "1",
      join(folder, "still.jpg"),
    ]);
  } finally {
    rmSync(folder, { recursive: true, force: true });
  }
  return problems;
}

/** Names from the output of `ffmpeg -decoders`, `-encoders`, `-filters`, `-demuxers` or `-muxers`. */
export function parseList(text) {
  const names = new Set();
  for (const line of text.split("\n")) {
    // Lines like “ V....D mjpeg   Motion JPEG”: flag letters, then one name or several with commas (mov,mp4,m4a).
    const listedMatch = /^\s*[A-Z.|d]{1,6}\s+([\w,]+)\s/.exec(line);
    if (listedMatch) for (const name of listedMatch[1].split(",")) names.add(name);
  }
  return names;
}

/** Missing components per list; empty if everything is there. */
export function missing(lists, required = REQUIRED) {
  const out = {};
  for (const [kind, need] of Object.entries(required)) {
    const have = lists[kind] ?? new Set();
    const gone = need.filter((name) => !have.has(name));
    if (gone.length) out[kind] = gone;
  }
  return out;
}
