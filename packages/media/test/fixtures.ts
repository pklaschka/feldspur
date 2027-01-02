/**
 * Test fixtures generated at runtime with FFmpeg. There are no
 * media files in the repository, and real research data never appears.
 */
import { execFileSync } from "node:child_process";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import type { MontageFormat } from "../src/montage/layout.shared.ts";

/** Video arguments per codec beside H.264: HEVC (libx265) and MPEG-4 Part 2, which the app window does not play. */
const VIDEO_CODEC_ARGS = {
  hevc: ["-c:v", "libx265", "-preset", "ultrafast", "-x265-params", "log-level=error"],
  mpeg4: ["-c:v", "mpeg4"],
} as const;

/**
 * Smallest montage format (360p, 10 frames/s): for tests that need a real video but check neither its size nor its
 * frame rate. Encodes several times faster than the default 720p25.
 */
export const SMALL: MontageFormat = { height: 360, fps: 10, quality: "balanced" };

let h264Args: string[] | null = null;

export function hasFFmpeg(): boolean {
  try {
    execFileSync("ffmpeg", ["-version"], { stdio: "ignore" });
    execFileSync("ffprobe", ["-version"], { stdio: "ignore" });
    return true;
  } catch {
    return false;
  }
}

export function runFFmpeg(...args: string[]) {
  return execFileSync("ffmpeg", ["-v", "error", "-y", ...args]);
}

/**
 * H.264 encoder for generated videos: libx264 where available (development, macOS, Windows). The LGPL version from the
 * installer, with which CI checks on Linux, has OpenH264 instead.
 */
export function getH264Args(): string[] {
  if (!h264Args) {
    const encoders = execFileSync("ffmpeg", ["-hide_banner", "-encoders"], { encoding: "utf8" });
    h264Args = / libx264 /.test(encoders) ? ["-c:v", "libx264", "-preset", "ultrafast"] : ["-c:v", "libopenh264"];
  }
  return h264Args;
}

/** Whether the installed ffmpeg can write HEVC (libx265), for the test that HEVC is taken over. */
export function hasX265(): boolean {
  try {
    return / libx265 /.test(execFileSync("ffmpeg", ["-hide_banner", "-encoders"], { encoding: "utf8" }));
  } catch {
    return false;
  }
}

export function makeVideo(
  path: string,
  options: { seconds: number; creationTime?: string; codec?: keyof typeof VIDEO_CODEC_ARGS },
) {
  runFFmpeg(
    "-f",
    "lavfi",
    "-i",
    `testsrc2=size=160x90:rate=10:duration=${options.seconds}`,
    "-f",
    "lavfi",
    "-i",
    `sine=frequency=440:duration=${options.seconds}`,
    ...(options.codec ? VIDEO_CODEC_ARGS[options.codec] : getH264Args()),
    "-c:a",
    "aac",
    "-shortest",
    ...(options.creationTime ? ["-metadata", `creation_time=${options.creationTime}`] : []),
    path,
  );
}

export function makeAudio(
  path: string,
  options: { seconds: number; creationTime?: string; bwf?: { date: string; time: string } },
) {
  runFFmpeg(
    "-f",
    "lavfi",
    "-i",
    `sine=frequency=220:duration=${options.seconds}`,
    ...(options.creationTime ? ["-metadata", `creation_time=${options.creationTime}`] : []),
    ...(options.bwf
      ? [
          "-metadata",
          `origination_date=${options.bwf.date}`,
          "-metadata",
          `origination_time=${options.bwf.time}`,
          "-write_bext",
          "1",
        ]
      : []),
    path,
  );
}

export function makePhoto(
  path: string,
  color: string,
  exif?: { make: string; model: string; dateTimeOriginal: string },
) {
  runFFmpeg("-f", "lavfi", "-i", `color=c=${color}:size=64x48:duration=1`, "-frames:v", "1", path);
  if (exif) {
    const jpg = readFileSync(path);
    writeFileSync(
      path,
      Buffer.concat([
        jpg.subarray(0, 2),
        createExifSegment(exif.make, exif.model, exif.dateTimeOriginal),
        jpg.subarray(2),
      ]),
    );
  }
}

/**
 * Invented diary page: lined paper with “writing” as grey strokes,
 * in paragraphs, so entries can be drawn on it as frames.
 */
export function makeDiaryPage(path: string, seed: number) {
  const width = 620;
  const height = 877;
  const boxes: string[] = [];
  for (let top = 70; top < height - 40; top += 26)
    boxes.push(`drawbox=x=40:y=${top}:w=${width - 80}:h=1:color=0xc9d6e8:t=fill`);
  boxes.push(`drawbox=x=78:y=40:w=1:h=${height - 70}:color=0xe8b4b4:t=fill`);
  let randomState = seed * 9301 + 49297;
  const getRandom = () => (randomState = (randomState * 9301 + 49297) % 233280) / 233280;
  let line = 0;
  for (let top = 70 + 26 * 1; top < height - 60; top += 26, line++) {
    if (line % 7 === 6) continue; // Absatz
    const words = 3 + Math.floor(getRandom() * 6);
    let left = line % 7 === 0 ? 92 : 88;
    for (let wordIndex = 0; wordIndex < words && left < width - 70; wordIndex++) {
      const length = 18 + Math.floor(getRandom() * 46);
      boxes.push(`drawbox=x=${left}:y=${top - 12}:w=${Math.min(length, width - 50 - left)}:h=3:color=0x3a3f58:t=fill`);
      left += length + 9;
    }
  }
  runFFmpeg(
    "-f",
    "lavfi",
    "-i",
    `color=c=0xf6f0e1:size=${width}x${height}:duration=1`,
    "-vf",
    boxes.join(","),
    "-frames:v",
    "1",
    path,
  );
}

/**
 * Invented PDF scan: a few lines of text on light paper per page.
 * Written by hand, so the tests get by without a PDF library.
 */
export function makePDF(path: string, pages: string[][]) {
  const escapePDFText = (text: string) => text.replace(/[\\()]/g, (character) => `\\${character}`);
  const objects: string[] = [];
  const addObject = (body: string) => objects.push(body) && objects.length;
  const catalog = addObject("");
  const tree = addObject("");
  const font = addObject("<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>");
  const kids = pages.map((lines) => {
    const contentOperators = [
      "0.96 0.94 0.88 rg 0 0 420 595 re f",
      "0.23 0.25 0.35 rg",
      "BT /F1 14 Tf 40 540 Td 22 TL",
    ];
    for (const line of lines) contentOperators.push(`(${escapePDFText(line)}) Tj T*`);
    contentOperators.push("ET");
    const stream = contentOperators.join("\n");
    const content = addObject(`<< /Length ${Buffer.byteLength(stream, "latin1")} >>\nstream\n${stream}\nendstream`);
    return addObject(
      `<< /Type /Page /Parent ${tree} 0 R /MediaBox [0 0 420 595] /Resources << /Font << /F1 ${font} 0 R >> >> /Contents ${content} 0 R >>`,
    );
  });
  objects[catalog - 1] = `<< /Type /Catalog /Pages ${tree} 0 R >>`;
  objects[tree - 1] = `<< /Type /Pages /Kids [${kids.map((kid) => `${kid} 0 R`).join(" ")}] /Count ${kids.length} >>`;
  let out = "%PDF-1.4\n";
  const offsets: number[] = [];
  objects.forEach((body, index) => {
    offsets.push(Buffer.byteLength(out, "latin1"));
    out += `${index + 1} 0 obj\n${body}\nendobj\n`;
  });
  const xrefOffset = Buffer.byteLength(out, "latin1");
  out += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  for (const offset of offsets) out += `${String(offset).padStart(10, "0")} 00000 n \n`;
  out += `trailer\n<< /Size ${objects.length + 1} /Root ${catalog} 0 R >>\nstartxref\n${xrefOffset}\n%%EOF\n`;
  writeFileSync(path, out, "latin1");
}

/** A small invented field day like in the test package, only shorter. */
export function makeFieldDay(folder: string) {
  mkdirSync(join(folder, "Kamera"), { recursive: true });
  mkdirSync(join(folder, "Handy"), { recursive: true });
  makeAudio(join(folder, "ZOOM0004.m4a"), { seconds: 6, creationTime: "2026-09-14T08:15:00.000000Z" });
  makeVideo(join(folder, "Kamera", "C0012.MP4"), { seconds: 2, creationTime: "2026-09-14T08:18:47.000000Z" });
  makeVideo(join(folder, "Kamera", "C0013.MP4"), { seconds: 2, creationTime: "2026-09-14T08:42:57.000000Z" });
  makePhoto(join(folder, "Handy", "IMG_0231.jpg"), "0x8a4fbf", {
    make: "Beispiel",
    model: "Handy Testperson A",
    dateTimeOriginal: "2026:09:14 10:12:34",
  });
  makePhoto(join(folder, "Handy", "IMG_20260914_104050.jpg"), "0x1f8a70");
  makePhoto(join(folder, "Tagebuch_S01.jpg"), "0xc2703d");
  writeFileSync(join(folder, ".DS_Store"), "x");
  writeFileSync(join(folder, "Kamera", "C0012M01.XML"), "<x/>");
}

export function makeSyncAudio(
  path: string,
  options: { seconds: number; creationTime?: string; talk?: [number, number][]; sharpSounds?: number[] },
) {
  runFFmpeg(
    "-f",
    "lavfi",
    "-i",
    `aevalsrc=exprs='${formatAudioExpression(options)}':s=8000:d=${options.seconds}`,
    "-c:a",
    "aac",
    ...(options.creationTime ? ["-metadata", `creation_time=${options.creationTime}`] : []),
    path,
  );
}

export function makeSyncVideo(
  path: string,
  options: { seconds: number; creationTime?: string; talk?: [number, number][]; sharpSounds?: number[] },
) {
  runFFmpeg(
    "-f",
    "lavfi",
    "-i",
    `testsrc2=size=160x90:rate=5:duration=${options.seconds}`,
    "-f",
    "lavfi",
    "-i",
    `aevalsrc=exprs='${formatAudioExpression(options)}':s=8000:d=${options.seconds}`,
    ...getH264Args(),
    "-c:a",
    "aac",
    "-shortest",
    ...(options.creationTime ? ["-metadata", `creation_time=${options.creationTime}`] : []),
    path,
  );
}

/**
 * Field day for aligning: voice recorder 10 min from 10:15:00 (reference), with
 * conversations at the beginning and end and long silence in between. The camera runs
 * 2:47 fast; there are sharp sounds in both clips.
 */
export function makeSyncDay(folder: string) {
  mkdirSync(folder, { recursive: true });
  makeSyncAudio(join(folder, "ZOOM0001.m4a"), {
    seconds: 600,
    creationTime: "2026-09-14T08:15:00.000000Z",
    talk: [
      [0, 60],
      [480, 540],
    ],
    sharpSounds: [80, 300, 502.5],
  });
  // Clip 1: real time 10:16:00 (= recorder 60 s), camera shows 10:18:47. Sharp sound at 20 s.
  makeSyncVideo(join(folder, "C0001.MP4"), {
    seconds: 30,
    creationTime: "2026-09-14T08:18:47.000000Z",
    sharpSounds: [20],
  });
  // Clip 2: real time 10:23:00 (= recorder 480 s), camera shows 10:25:47. Sharp sound at 22.5 s.
  makeSyncVideo(join(folder, "C0002.MP4"), {
    seconds: 30,
    creationTime: "2026-09-14T08:25:47.000000Z",
    sharpSounds: [22.5],
  });
}

/** Minimal EXIF (Make, Model, DateTimeOriginal) as an APP1 segment. */
function createExifSegment(make: string, model: string, dateTimeOriginal: string): Buffer {
  const toAscii = (text: string) => Buffer.from(`${text}\0`, "ascii");
  const makeBytes = toAscii(make);
  const modelBytes = toAscii(model);
  const dateTimeOriginalBytes = toAscii(dateTimeOriginal);
  // TIFF layout (little endian): header 8 | IFD0 (3 entries) | ExifIFD (1 entry) | data
  const ifd0Size = 2 + 3 * 12 + 4;
  const exifIfdSize = 2 + 1 * 12 + 4;
  const ifd0 = 8;
  const exifIfd = ifd0 + ifd0Size;
  let data = exifIfd + exifIfdSize;
  const tiff = Buffer.alloc(data + makeBytes.length + modelBytes.length + dateTimeOriginalBytes.length);
  tiff.write("II", 0, "ascii");
  tiff.writeUInt16LE(42, 2);
  tiff.writeUInt32LE(ifd0, 4);
  const writeEntry = (at: number, tag: number, type: number, count: number, value: number) => {
    tiff.writeUInt16LE(tag, at);
    tiff.writeUInt16LE(type, at + 2);
    tiff.writeUInt32LE(count, at + 4);
    tiff.writeUInt32LE(value, at + 8);
  };
  tiff.writeUInt16LE(3, ifd0);
  const makeAt = data;
  makeBytes.copy(tiff, data);
  data += makeBytes.length;
  const modelAt = data;
  modelBytes.copy(tiff, data);
  data += modelBytes.length;
  const dtoAt = data;
  dateTimeOriginalBytes.copy(tiff, data);
  writeEntry(ifd0 + 2, 0x010f, 2, makeBytes.length, makeAt);
  writeEntry(ifd0 + 14, 0x0110, 2, modelBytes.length, modelAt);
  writeEntry(ifd0 + 26, 0x8769, 4, 1, exifIfd);
  tiff.writeUInt32LE(0, ifd0 + 38);
  tiff.writeUInt16LE(1, exifIfd);
  writeEntry(exifIfd + 2, 0x9003, 2, dateTimeOriginalBytes.length, dtoAt);
  tiff.writeUInt32LE(0, exifIfd + 14);
  const payload = Buffer.concat([Buffer.from("Exif\0\0", "binary"), tiff]);
  const head = Buffer.alloc(4);
  head.writeUInt16BE(0xffe1, 0);
  head.writeUInt16BE(payload.length + 2, 2);
  return Buffer.concat([head, payload]);
}

/** Expression for FFmpeg aevalsrc: room noise, speech sections (tones), sharp sounds. */
function formatAudioExpression(options: { talk?: [number, number][]; sharpSounds?: number[] }): string {
  const noise = "0.003*(random(0)-0.5)";
  const talkExpressions = (options.talk ?? []).map(
    ([fromSeconds, toSeconds]) => `between(t,${fromSeconds},${toSeconds})*lt(mod(t,4),2)*0.3*sin(2*PI*220*t)`,
  );
  const sharpSounds = (options.sharpSounds ?? []).map(
    (sharpSoundSeconds) =>
      `if(between(t,${sharpSoundSeconds},${sharpSoundSeconds + 0.2}),0.9*(random(1)-0.5)*exp(-(t-${sharpSoundSeconds})*40),0)`,
  );
  return [noise, ...talkExpressions, ...sharpSounds].join("+");
}
