/**
 * Read metadata from audio/video (ffprobe) and from images (EXIF).
 *
 * Context: “Einsammeln” (collect) step. `packages/media/src/import/import.ts` reads every new file with it; the time evidence
 * (`TimeEvidence`) from tags and EXIF is formed by `packages/media/src/import/evidence.ts`. Only reading happens here, no
 * interpreting. In addition `packages/media/src/montage/montage-video.ts` asks via `probeMedia` whether a video has an audio
 * track.
 */
import { readFile } from "node:fs/promises";
import exifr from "exifr";
import type { Source } from "@feldspur/core";
import { PROBE_TIMEOUT_MS, runTool } from "../process.ts";

/** What ffprobe says about an audio or video file. */
export interface MediaProbe {
  /** Length according to the container; null if ffprobe names none. */
  durationMs: number | null;
  hasVideo: boolean;
  hasAudio: boolean;
  /** All tags from container and streams, keys in lower case. */
  tags: Record<string, string>;
  formatName: string;
  width?: number;
  height?: number;
  /** Frame rate of the video as a fraction (50/1, 30000/1001), to convert a timecode into time. */
  frameRate?: { num: number; den: number };
  /** Codec of the video track as ffprobe names it (“h264”, “hevc”); absent without a video track. */
  videoCodec?: string;
}

/** EXIF details of an image, unchanged as text; interpretation (time zone, time evidence) happens when collecting. */
export interface ImageExif {
  make?: string;
  model?: string;
  /** "2026:09:14 10:12:34" as in the file. */
  dateTimeOriginal?: string;
  /** Fraction of a second of the capture time (`SubSecTimeOriginal`), as a digit sequence. */
  subSec?: string;
  /** Offset from UTC the camera recorded (`OffsetTimeOriginal`), e.g. "+02:00". */
  offsetTime?: string;
  gps?: { latitude: number; longitude: number };
}

interface FfprobeJson {
  format?: { duration?: string; format_name?: string; tags?: Record<string, string> };
  streams?: {
    codec_type?: string;
    codec_name?: string;
    width?: number;
    height?: number;
    r_frame_rate?: string;
    tags?: Record<string, string>;
  }[];
}

/** "30000/1001" → { num, den }; "0/0" and nonsense → undefined. */
export function parseFrameRate(text: string | undefined): { num: number; den: number } | undefined {
  const match = /^(\d+)\/(\d+)$/.exec(text ?? "");
  if (!match) return undefined;
  const [num, den] = [Number(match[1]), Number(match[2])];
  return num > 0 && den > 0 && num / den <= 1000 ? { num, den } : undefined;
}

/** Starts ffprobe for a file. Throws a `ToolError` if the file is not readable or not media. */
export async function probeMedia(path: string, options: { abortSignal?: AbortSignal } = {}): Promise<MediaProbe> {
  const stdout = await runTool(
    "ffprobe",
    ["-v", "error", "-print_format", "json", "-show_format", "-show_streams", path],
    {
      abortSignal: options.abortSignal,
      timeoutMs: PROBE_TIMEOUT_MS,
    },
  );
  const probed = JSON.parse(stdout) as FfprobeJson;
  const tags: Record<string, string> = {};
  // Stream tags first, container tags overwrite: the container is authoritative.
  for (const stream of probed.streams ?? [])
    for (const [key, value] of Object.entries(stream.tags ?? {})) tags[key.toLowerCase()] ??= value;
  for (const [key, value] of Object.entries(probed.format?.tags ?? {})) tags[key.toLowerCase()] = value;
  const video = probed.streams?.find((stream) => stream.codec_type === "video");
  const durationSeconds = Number(probed.format?.duration);
  const frameRate = parseFrameRate(video?.r_frame_rate);
  return {
    durationMs: Number.isFinite(durationSeconds) ? Math.round(durationSeconds * 1000) : null,
    hasVideo: !!video,
    hasAudio: !!probed.streams?.some((stream) => stream.codec_type === "audio"),
    tags,
    formatName: probed.format?.format_name ?? "",
    ...(video?.width ? { width: video.width } : {}),
    ...(video?.height ? { height: video.height } : {}),
    ...(frameRate ? { frameRate } : {}),
    ...(video?.codec_name ? { videoCodec: video.codec_name } : {}),
  };
}

/**
 * Whether a file is an audio or video recording whose sound can be measured. A video that ffprobe found to have no
 * audio track when it was collected (`inspectFile`) is not: decoding its sound would only fail, each time anew.
 */
export function isRecordingWithSound({ sourceKind, metadata }: Pick<Source, "sourceKind" | "metadata">): boolean {
  const mediaProbe = metadata.media as Partial<MediaProbe> | undefined;
  return sourceKind === "audio" || (sourceKind === "video" && mediaProbe?.hasAudio !== false);
}

/**
 * Width and height of a video's picture, as ffprobe named them when the file was collected.
 *
 * @returns null for a file without such a note: a sound recording, an image, a video ffprobe could not read.
 */
export function getVideoPictureSize({ metadata }: Pick<Source, "metadata">): {
  widthPx: number;
  heightPx: number;
} | null {
  const mediaProbe = metadata.media as Partial<MediaProbe> | undefined;
  return mediaProbe?.width && mediaProbe.height ? { widthPx: mediaProbe.width, heightPx: mediaProbe.height } : null;
}

/** EXIF of an image; null if the file is not readable or contains none of the wanted details. */
export async function readImageExif(path: string): Promise<ImageExif | null> {
  let raw: Record<string, unknown> | undefined;
  try {
    // A Buffer bypasses exifr 7.1.3's FileHandle path, which is incompatible with Node 26.
    raw = (await exifr.parse(await readFile(path), {
      tiff: true,
      exif: true,
      gps: true,
      reviveValues: false,
      pick: [
        "Make",
        "Model",
        "DateTimeOriginal",
        "CreateDate",
        "SubSecTimeOriginal",
        "OffsetTimeOriginal",
        "latitude",
        "longitude",
      ],
    })) as Record<string, unknown> | undefined;
  } catch {
    return null;
  }
  if (!raw) return null;
  const toTrimmedStringOrUndefined = (value: unknown) =>
    typeof value === "string" && value.trim() ? value.trim() : undefined;
  const out: ImageExif = {};
  const set = <K extends keyof ImageExif>(key: K, value: ImageExif[K] | undefined) => {
    if (value !== undefined) out[key] = value;
  };
  set("make", toTrimmedStringOrUndefined(raw.Make));
  set("model", toTrimmedStringOrUndefined(raw.Model));
  set(
    "dateTimeOriginal",
    toTrimmedStringOrUndefined(raw.DateTimeOriginal) ?? toTrimmedStringOrUndefined(raw.CreateDate),
  );
  set("subSec", toTrimmedStringOrUndefined(raw.SubSecTimeOriginal));
  set("offsetTime", toTrimmedStringOrUndefined(raw.OffsetTimeOriginal));
  if (typeof raw.latitude === "number" && typeof raw.longitude === "number") {
    out.gps = { latitude: raw.latitude, longitude: raw.longitude };
  }
  return Object.keys(out).length ? out : null;
}
