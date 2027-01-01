/**
 * Stills for session transcript and montage: photos scaled down, diary frames cut out.
 * Runs via ffmpeg, the originals stay untouched.
 *
 * Context: export of a session. Called by `getStill` in `export-stills.ts` for the images in the
 * session transcript. For formats ffmpeg cannot handle (PDF), `getStill` asks the UI for an
 * image instead.
 */
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import type { Source } from "@feldspur/core";
import { runTool, STILL_TIMEOUT_MS } from "../process.ts";
import { defineErrors, type ErrorsOf, defineOutsideError } from "@feldspur/core/errors";
import type { ImageRef } from "../session-transcript/index.shared.ts";

/** Finished still: JPEG data and size in pixels. */
export interface Still {
  jpegData: Buffer;
  width: number;
  height: number;
}

const E = defineErrors("media/stills", {
  stillUnreadable: defineOutsideError<{ fileName: string }>(),
});
/** Errors from this module; their texts are in `apps/desktop/src/renderer/errors/texts/`. */
export type StillsErrors = ErrorsOf<typeof E>;

const RASTER = /\.(jpe?g|png|webp|tiff?|bmp|gif|heic|heif)$/i;

/**
 * Still as JPEG, at most maxWidth wide. A frame (relative coordinates)
 * cuts out the section. Returns null if the file is not a raster image.
 */
export async function renderStill(
  source: Source,
  ref: ImageRef,
  outFolder: string,
  /** `stillName`: file name without extension in `outFolder` (the export's working folder). */
  options: { maxWidth?: number; stillName: string; abortSignal?: AbortSignal },
): Promise<Still | null> {
  if (!canRenderStill(source)) return null;
  const maxW = options.maxWidth ?? 1000;
  const diaryEntryFrame = ref.diaryEntryFrame;
  const filters: string[] = [];
  // A frame over (almost) the whole image needs no cropping.
  if (diaryEntryFrame && (diaryEntryFrame.width < 0.999 || diaryEntryFrame.height < 0.999)) {
    const formatFraction = (value: number) => value.toFixed(5);
    filters.push(
      `crop=iw*${formatFraction(diaryEntryFrame.width)}:ih*${formatFraction(diaryEntryFrame.height)}:iw*${formatFraction(diaryEntryFrame.x)}:ih*${formatFraction(diaryEntryFrame.y)}`,
    );
  }
  // Never enlarge; even dimensions for later video use.
  filters.push(`scale='min(${maxW},iw)':-2`);
  const out = join(outFolder, `${options.stillName}.jpg`);
  await runTool(
    "ffmpeg",
    [
      "-hide_banner",
      "-loglevel",
      "error",
      "-y",
      "-i",
      source.originalPath,
      "-vf",
      filters.join(","),
      "-frames:v",
      "1",
      "-q:v",
      "3",
      out,
    ],
    { abortSignal: options.abortSignal, timeoutMs: STILL_TIMEOUT_MS },
  );
  const jpegData = await readFile(out);
  const size = getJpegSize(jpegData);
  if (!size) throw E.stillUnreadable({ fileName: source.fileName });
  return { jpegData, ...size };
}

/** Can the section be produced with ffmpeg? PDFs cannot (that would need a PDF renderer). */
export function canRenderStill(source: Source): boolean {
  return RASTER.test(source.fileName);
}

/** Size from the JPEG header (SOF marker). */
export function getJpegSize(buffer: Buffer): { width: number; height: number } | null {
  let markerOffset = 2;
  while (markerOffset + 9 < buffer.length) {
    if (buffer[markerOffset] !== 0xff) return null;
    const marker = buffer[markerOffset + 1]!;
    const length = buffer.readUInt16BE(markerOffset + 2);
    if (marker >= 0xc0 && marker <= 0xcf && marker !== 0xc4 && marker !== 0xc8 && marker !== 0xcc) {
      return { height: buffer.readUInt16BE(markerOffset + 5), width: buffer.readUInt16BE(markerOffset + 7) };
    }
    markerOffset += 2 + length;
  }
  return null;
}
