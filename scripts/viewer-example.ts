/**
 * Writes an example of the exported viewer (the HTML file with a montage video beside it) into a folder, to look at
 * its design in a browser without exporting a real project: the made-up session of the designs `vorschau` and
 * `vorschau-kontext` (`gallery-preview-session.ts`), with drawn pictures and a short drawn video (needs `ffmpeg`).
 *
 *   vpx --import ./scripts/raw-imports.mjs scripts/viewer-example.ts <folder>
 *
 * Writes `Beispiel.html`, `Beispiel-ohne-Video.html` (names a video that is not there) and `Beispiel.mp4`.
 */
import { spawnSync } from "node:child_process";
import { mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { createSessionTranscript, getSessionTranscriptOptions } from "@feldspur/media";
import { formatMixTrackTitle } from "../packages/media/src/montage-video.ts";
import { formatSessionTranscriptHtml } from "../packages/media/src/viewer/html.ts";
import type { Still } from "../packages/media/src/stills.ts";
import { createDesignStore, SESSION_ID } from "./gallery-preview-session.ts";

const VIDEO_FILE_NAME = "Beispiel.mp4";
const STILL_WIDTH = 640;
const STILL_HEIGHT = 400;

/** Runs ffmpeg with a drawn source (`lavfi`) and stops the script if it fails. */
function drawWithFFmpeg(args: string[]): void {
  const result = spawnSync("ffmpeg", ["-y", "-loglevel", "error", ...args], { stdio: "inherit" });
  if (result.status !== 0) throw new Error("ffmpeg could not draw the example");
}

/** A drawn picture in place of each photo and scan. */
function drawStill(folder: string): Still {
  const path = join(folder, ".still.jpg");
  drawWithFFmpeg([
    "-f",
    "lavfi",
    "-i",
    `color=color=0xc9b08a:size=${STILL_WIDTH}x${STILL_HEIGHT}:rate=1`,
    "-vf",
    "drawgrid=width=64:height=50:color=0x6b4a2a@0.4",
    "-frames:v",
    "1",
    path,
  ]);
  const still = { jpegData: readFileSync(path), width: STILL_WIDTH, height: STILL_HEIGHT };
  rmSync(path);
  return still;
}

/**
 * A drawn video as long as the montage, in place of the montage video: one picture a second and a low tone, so the
 * file stays small.
 */
function drawVideo(folder: string, durationSeconds: number): void {
  drawWithFFmpeg([
    "-f",
    "lavfi",
    "-i",
    `color=color=0x7d8a6a:size=640x360:rate=1:duration=${durationSeconds}`,
    "-f",
    "lavfi",
    "-i",
    `sine=frequency=220:sample_rate=8000:duration=${durationSeconds}`,
    "-vf",
    "drawgrid=width=80:height=60:color=0xe9ecdf@0.35",
    "-c:v",
    "libx264",
    "-preset",
    "ultrafast",
    "-pix_fmt",
    "yuv420p",
    "-c:a",
    "aac",
    "-b:a",
    "16k",
    "-shortest",
    join(folder, VIDEO_FILE_NAME),
  ]);
}

const folder = resolve(process.argv[2] ?? "viewer-example");
mkdirSync(folder, { recursive: true });
const store = createDesignStore();
try {
  const sessionTranscript = createSessionTranscript(
    store,
    SESSION_ID,
    getSessionTranscriptOptions(store, SESSION_ID, "realtime"),
  );
  const still = drawStill(folder);
  const viewerOptions = {
    stills: new Map(sessionTranscript.sessionTranscriptEntries.map((entry) => [entry, entry.images.map(() => still)])),
    contextStills: new Map(
      sessionTranscript.context.map((contextItem) => [contextItem, contextItem.images.map(() => still)]),
    ),
    audioTracks: [{ title: formatMixTrackTitle() }],
  };
  drawVideo(folder, Math.ceil(sessionTranscript.plan.durationMs / 1000));
  writeFileSync(
    join(folder, "Beispiel.html"),
    formatSessionTranscriptHtml(sessionTranscript, { ...viewerOptions, mediaFileName: VIDEO_FILE_NAME }),
  );
  writeFileSync(
    join(folder, "Beispiel-ohne-Video.html"),
    formatSessionTranscriptHtml(sessionTranscript, { ...viewerOptions, mediaFileName: "Fehlt.mp4" }),
  );
  console.log(`Example of the viewer written to ${folder}`);
} finally {
  store.close();
}
