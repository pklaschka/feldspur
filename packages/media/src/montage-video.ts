/**
 * Montage video: only what is needed for matching. Episodes at full length with short cards
 * for skipped intervals, or everything in real time.
 *
 * Layout (default 1280×720, 25 fps; selectable, `MontageFormat`): at the top time of day, session and montage ID; in
 * the middle the running
 * videos (simultaneous ones side by side) with short label, file and position in the original; at the bottom the
 * running audio sources. Photos and diary are in the session transcript, not in the video.
 * Text is drawn by an OverlayRenderer (in the app: the UI via canvas), because the
 * LGPL build of ffmpeg cannot set text everywhere. Without a renderer the video is still
 * created, just without overlays.
 *
 * Where no video runs, there is one frame per second (the time of day does not change more often), otherwise as many as
 * the format specifies:
 * the frame rate in the finished video therefore varies, the times stay exact to the frame (issue #249).
 *
 * The video is created shot by shot with fixed parameters and joined without re-encoding.
 * The audio is produced as PCM per shot and encoded once per track at the end (in parts at the same time,
 * `aac-parts.ts`), so it matches the
 * frame time exactly to the sample.
 *
 * Audio tracks: track 1 is always the mix (or only the main source) and marked as default; that is what
 * MAXQDA and every player play. On request one track of its own per device follows, as long as the video and silent
 * where
 * the device is not running (issue #122). Editing programs, VLC and the viewer can play them individually.
 *
 * Context: “Ausgeben” (export) step. `exportSession` (`packages/media/src/export.ts`) calls `renderMontage` with the
 * finished session transcript (`SessionTranscript`). The path inside: `planShots` splits the montage into shots
 * (`MontageShot`), `chunks` splits long shots into segments of at most one minute, each segment is rendered
 * individually and stored in the cache, at the end one ffmpeg run joins image, audio and chapters. The
 * `OverlayRenderer` is provided by the main process (`askRendererForOverlays` in
 * `apps/desktop/src/main/export-renderer-bridge.ts`); the UI draws them.
 * `planShots` is also the basis for the preview (`montage-preview.ts`), the Resolve edit list (`fcpxml.ts`) and the
 * viewer (`viewer/html.ts`).
 */
import { createHash } from "node:crypto";
import { mkdir, readdir, rm, stat, utimes, writeFile } from "node:fs/promises";
import { availableParallelism } from "node:os";
import { basename, join } from "node:path";
import {
  toPlainTimeString,
  getSessionSegments,
  type AppliedVolume,
  type Id,
  type Placement,
  type Source,
} from "@feldspur/core";
import type { SessionTranscript } from "./session-transcript.ts";
import {
  DEFAULT_FORMAT,
  isDefaultFormat,
  MAX_TILES,
  getMontageLayout,
  getVideoTiles,
  getWidthFor,
  type MontageFormat,
} from "./layout.ts";
import { encodeAacParts, createLimiter } from "./aac-parts.ts";
import { getAppliedVolumeFFmpegFilter } from "./audio.ts";
import { log, logSince } from "./log.ts";
import { moveFile } from "./move-file.ts";
import { probeMedia } from "./probe.ts";
import { PROBE_TIMEOUT_MS, runTool, STALL_MS, ToolError } from "./process.ts";
import { toMilliseconds, type PlainDateTimeMs } from "@feldspur/core/time";

/** Duration of one frame in ms at `fps` frames per second. */
const getFrameDurationMs = (fps: number) => 1000 / fps;
/** Sample rate of the audio in the montage video, in Hz. */
const RATE = 48_000;

/** What stays the same for the whole montage (header). */
export interface OverlayHeader {
  title: string;
  date: string;
  /**
   * Matches video and session transcript to each other: the first two blocks of the montage ID, e.g. “FS-7KQ2-M9XD”.
   */
  montageId: string;
  montageModeLabel: string;
}

/** Origin of a running file at one position: for finding it again in the original. */
export interface OverlayMedia {
  /** Short label and device, e.g. “V-01 Kamera Stativ”. */
  label: string;
  fileName: string;
  /** Position in the original file, in ms from its start. */
  atMediaMs: number;
}

/** What can be seen in one second of montage. */
export interface OverlayFrame {
  /** Position in the montage video, in ms from its start. */
  montageMs: number;
  /** Date and time at the session's place at this position (`PlainDateTimeMs`); in cards the start of the interval. */
  plainDateTimeMs: PlainDateTimeMs;
  /** episode: episode; gap: interval in real time; card: short card for an interval. */
  kind: "episode" | "gap" | "card";
  title: string;
  /** Text of a card. */
  body: string;
  /** Running videos, in the order of the cells. */
  tiles: OverlayMedia[];
  /** Running audio sources without an image of their own. */
  sounds: OverlayMedia[];
}

/**
 * Draws the overlays: for each entry in `frames` (one per second) a PNG at frame size that ffmpeg lays over the image.
 * Comes from outside because no text can be set here (see top of file).
 */
export type OverlayRenderer = (
  header: OverlayHeader,
  frames: OverlayFrame[],
  /** Format of the montage video: size of the PNGs and layout of the frame (`getMontageLayout`). */
  format: MontageFormat,
) => Promise<Buffer[]>;

/** A recording running in a shot, with the position at which the shot begins in it. */
export interface MediaRef {
  source: Source;
  /** Position in the file at the start of the shot. */
  fromMediaMs: number;
  /** Short label and device, e.g. “V-01 Kamera Stativ”. */
  label: string;
}

/**
 * Shot of the montage: a period in which the same recordings run throughout, or a card. Within a shot the frame
 * layout does not change (which videos in which cell, which audio sources).
 */
export interface MontageShot {
  /** Boundaries in frames from the start of the montage (`f1` exclusive). */
  startFrame: number;
  endFrame: number;
  kind: OverlayFrame["kind"];
  /** Time point at the start of the shot in session time (`plainDateTimeMs`); it runs along except in cards. */
  startPlainDateTimeMs: PlainDateTimeMs;
  title: string;
  body: string;
  /** Simultaneously running videos (at most MAX_TILES), side by side in the main area. */
  videos: MediaRef[];
  /** Running audio sources, the main source first (reference device, otherwise the longest). */
  audios: MediaRef[];
}

/**
 * Hardware decoding of the videos (`-hwaccel auto`) as long as it works. Normally ffmpeg falls back to software by
 * itself; but the static ffmpeg on Linux lacks the devices without graphics driver libraries (libva, CUDA), and it
 * crashes. If a segment fails with hardware decoding and succeeds without, Feldspur renders without until restart.
 * Deliberately no pattern in the error output: the messages differ per system and driver (VAAPI, VideoToolbox, D3D11),
 * a crash often leaves none at all.
 */
let hwaccel = true;

const removeHwaccel = (args: string[]) =>
  args.filter((arg, index) => arg !== "-hwaccel" && args[index - 1] !== "-hwaccel");

/** ffmpeg with progress: reports the output time already written in ms. */
async function runFFmpegWithProgress(
  args: string[],
  onWrittenMs: (writtenMs: number) => void,
  signal?: AbortSignal,
): Promise<void> {
  let buffer = "";
  await runTool("ffmpeg", ["-hide_banner", "-loglevel", "error", "-nostats", "-progress", "pipe:1", "-y", ...args], {
    signal,
    // ffmpeg reports progress about every half second; if it stops, the process is hanging.
    idleTimeoutMs: STALL_MS,
    onStdout: (chunk) => {
      buffer += chunk.toString();
      const lines = buffer.split("\n");
      buffer = lines.pop() ?? "";
      for (const line of lines) {
        const match = /^out_time_us=(\d+)/.exec(line);
        if (match) onWrittenMs(Number(match[1]) / 1000);
      }
    },
  });
}

/** ffmpeg without progress, for the short runs (audio per shot, joining). */
async function runFFmpeg(args: string[], signal?: AbortSignal): Promise<void> {
  await runTool("ffmpeg", ["-hide_banner", "-loglevel", "error", "-y", ...args], { signal });
}

/**
 * Image with running video, kbit/s, for the size estimate: a medium value. The encoders aim for quality, not a bit rate
 * (see `encoders`); calm images lie below, busy ones above. The learned factor in the app evens out the rest.
 */
const VIDEO_KBPS = 3000;
/** Audio track 1 (mix or main source) and each track per device, kbit/s. */
const MIX_KBPS = 160;
const DEVICE_TRACK_KBPS = 128;

/**
 * Image without running video (card, time of day on an empty background), kbit/s. Hardware encoders save less there
 * than libx264; the value lies in between, the learned factor in the app evens out the rest.
 */
const STILL_KBPS = 600;

/**
 * How much image a format needs compared with 1280 × 720 at 25 frames/s (issue #250), for the size estimate and the
 * upper bit rate limit: linear with the number of pixels, with the square root of the frame rate. Fewer frames per
 * second save less than their share, because more changes between two frames. Without video (`still`) there is only one
 * frame per second anyway; there only the pixels count.
 */
function getPictureScale(format: MontageFormat, still = false): number {
  const pixels =
    (getWidthFor(format.height) * format.height) / (getWidthFor(DEFAULT_FORMAT.height) * DEFAULT_FORMAT.height);
  return still ? pixels : pixels * Math.sqrt(format.fps / DEFAULT_FORMAT.fps);
}

/**
 * Approximate size of the montage video in bytes, shot by shot: full image bit rate only where a video runs,
 * otherwise hardly anything; audio only where an audio source runs (silence costs almost nothing in AAC). `video` is
 * the video with audio track 1, `deviceTracks` is added with one track per device (only from two devices with audio).
 * An estimate; depending on encoder and image the real file deviates.
 */
export function estimateMontageBytes(
  sessionTranscript: SessionTranscript,
  format: MontageFormat = DEFAULT_FORMAT,
  shots: MontageShot[] = planShots(sessionTranscript, format.fps),
): { video: number; deviceTracks: number } {
  const countBytes = (kbps: number, frames: number) => ((kbps * 1000) / 8) * (frames / format.fps);
  const videoKbps = VIDEO_KBPS * getPictureScale(format);
  const stillKbps = STILL_KBPS * getPictureScale(format, true);
  let video = 0;
  const perDevice = new Map<Id, number>();
  for (const shot of shots) {
    const frames = shot.endFrame - shot.startFrame;
    video += countBytes(shot.videos.length ? videoKbps : stillKbps, frames);
    if (shot.audios.length) video += countBytes(MIX_KBPS, frames);
    for (const id of new Set(
      shot.audios.map((audio) => audio.source.deviceId).filter((deviceId): deviceId is Id => !!deviceId),
    ))
      perDevice.set(id, (perDevice.get(id) ?? 0) + countBytes(DEVICE_TRACK_KBPS, frames));
  }
  const tracks = [...perDevice.values()];
  return {
    video: Math.round(video),
    deviceTracks: tracks.length >= 2 ? Math.round(tracks.reduce((byteSum, trackBytes) => byteSum + trackBytes, 0)) : 0,
  };
}

/**
 * Upper limit of the image bit rate (kbit/s) at 1280 × 720 and 25 frames/s, where an encoder needs one. It only applies
 * to very busy images (moving water, leaves in the wind); with 3000 kbit/s such images broke into blocks (issue #252).
 * In other formats it grows or shrinks like the image (`getMaxVideoKbps`).
 */
const MAX_VIDEO_KBPS = 8000;

/**
 * Upper limit of the image bit rate in format `format`, rounded to 100 kbit/s; `MAX_VIDEO_KBPS` in the default format.
 */
function getMaxVideoKbps(format: MontageFormat): number {
  return Math.round((MAX_VIDEO_KBPS * getPictureScale(format)) / 100) * 100;
}

/**
 * H.264 encoders in the order Feldspur tries them; the first one this ffmpeg knows and with which a test frame succeeds
 * is used. All aim for constant quality: calm images become small, busy ones get what they need. A fixed bit rate
 * cannot do that; it is only the fallback where the encoder can do nothing else.
 *
 * - libx264 (development): CRF.
 * - VideoToolbox (macOS): `-q:v` exists only on Apple Silicon with the hardware encoder; on Intel Macs ffmpeg rejects
 *   it, there the bit rate applies.
 * - Media Foundation (Windows): quality mode if the computer's encoder supports it, otherwise the bit rate.
 * - OpenH264 (Linux): knows no fixed quality; `-qmin` keeps it from exhausting the bit rate on calm images, the bit
 *   rate caps busy images.
 *
 * The levels are aligned with libx264 at CRF 23 (measured on calm, medium and very busy images, see issue #252):
 * similar quality at similar size. The encoders' computing time does not change because of it.
 */
function getEncoderCandidates(format: MontageFormat): (readonly [codec: string, ...args: string[]])[] {
  const max = `${getMaxVideoKbps(format)}k`;
  return [
    ["libx264", "-preset", "veryfast", "-crf", "23"],
    ["h264_videotoolbox", "-q:v", "55"],
    ["h264_videotoolbox", "-b:v", max],
    ["h264_mf", "-rate_control", "quality", "-quality", "40"],
    ["h264_mf", "-b:v", max],
    ["libopenh264", "-b:v", max, "-qmin", "26"],
    ["mpeg4", "-q:v", "4"],
  ];
}

/** Render a few frames at montage size and discard them: does the encoder accept these settings? */
async function isEncoderWorking(enc: string[], format: MontageFormat): Promise<boolean> {
  try {
    const frames = [
      "-f",
      "lavfi",
      "-i",
      `color=s=${getWidthFor(format.height)}x${format.height}:r=${format.fps}:d=0.2`,
      "-pix_fmt",
      "yuv420p",
    ];
    await runTool("ffmpeg", ["-hide_banner", "-loglevel", "error", ...frames, ...enc, "-f", "null", "-"], {
      timeoutMs: PROBE_TIMEOUT_MS,
    });
    return true;
  } catch (error) {
    log(
      "montage",
      `encoder ${enc.slice(1).join(" ")} does not work here: ${error instanceof Error ? error.message : String(error)}`,
    );
    return false;
  }
}

/**
 * The first entry from `encoders(format)` this ffmpeg knows (`listing` is the output of `ffmpeg -encoders`) and with
 * which a test frame in this format succeeds.
 */
export async function pickEncoder(
  listing: string,
  works: (enc: string[], format: MontageFormat) => Promise<boolean> = isEncoderWorking,
  format: MontageFormat = DEFAULT_FORMAT,
): Promise<string[]> {
  const has = (codec: string) => new RegExp(`^\\s*V\\S*\\s+${codec}\\s`, "m").test(listing);
  const known = getEncoderCandidates(format)
    .filter(([codec]) => has(codec))
    .map(([codec, ...args]) => ["-c:v", codec, ...args]);
  for (const enc of known) if (await works(enc, format)) return enc;
  // Nothing succeeds (e.g. an ffmpeg that does not run at all): stay with H.264 at a bit rate that every encoder
  // accepts, instead of falling back to MPEG-4. The segment then reports the actual error.
  return known.find((enc) => enc.includes("-b:v")) ?? known.at(-1) ?? ["-c:v", "mpeg4", "-q:v", "4"];
}

const encoderCache = new Map<string, Promise<string[]>>();
/**
 * Encoder arguments for the image in format `format`, determined once per program run and format: a hardware encoder
 * can reject one size that it accepts in another, and the upper bit rate limit depends on the format.
 */
export function findVideoEncoder(format: MontageFormat = DEFAULT_FORMAT): Promise<string[]> {
  const key = `${format.height}p${format.fps}`;
  let got = encoderCache.get(key);
  if (!got) {
    got = runTool("ffmpeg", ["-hide_banner", "-encoders"], { timeoutMs: PROBE_TIMEOUT_MS })
      .then((listing) => pickEncoder(listing, isEncoderWorking, format))
      .catch((error: unknown) => {
        // If ffmpeg could not be asked, try again next time instead of keeping the error.
        encoderCache.delete(key);
        throw error;
      });
    encoderCache.set(key, got);
  }
  return got;
}

/** Shots of the montage: boundaries where a recording begins or ends, in frames at `fps` frames per second. */
export function planShots(sessionTranscript: SessionTranscript, fps: number = DEFAULT_FORMAT.fps): MontageShot[] {
  const { input, resolvedTimeline, plan } = sessionTranscript;
  const devices = new Map(input.devices.map((device) => [device.id, device]));
  const place = (id: Id) => resolvedTimeline.placements.get(id);
  const recordings = input.sources.filter(
    (source) => (source.kind === "audio" || source.kind === "video") && place(source.id),
  );
  const refDevice = input.devices.find((device) => device.isReference)?.id;
  const toFrame = (montageMs: number) => Math.round(montageMs / getFrameDurationMs(fps));
  const isCovering = (source: Source, plainDateTimeMs: PlainDateTimeMs) => {
    const placement = place(source.id)!;
    return plainDateTimeMs >= placement.startPlainDateTimeMs && plainDateTimeMs < placement.endPlainDateTimeMs;
  };
  const formatSourceName = (source: Source) => {
    const device = source.deviceId ? devices.get(source.deviceId) : undefined;
    return `${source.label} ${device?.label ?? ""}`.trim();
  };

  const shots: MontageShot[] = [];
  for (const seg of plan.segments) {
    // Short card for a skipped interval.
    if (seg.kind === "card" && plan.montageMode !== "realtime") {
      const card = sessionTranscript.entries.find(
        (entry) => entry.kind === "card" && entry.montageMs === seg.montageStartMs,
      );
      shots.push({
        startFrame: toFrame(seg.montageStartMs),
        endFrame: toFrame(seg.montageStartMs + seg.montageMs),
        kind: "card",
        startPlainDateTimeMs: seg.startPlainDateTimeMs,
        title: seg.tail ? "Nachlauf" : "Zwischenzeit übersprungen",
        body: card ? `${card.plainTimeString}\n${card.body}` : "",
        videos: [],
        audios: [],
      });
      continue;
    }

    // Episode (or interval in real time): cut points at the start and end of every recording.
    const from = seg.startPlainDateTimeMs;
    const to = seg.endPlainDateTimeMs;
    const toMontageMs = (plainDateTimeMs: PlainDateTimeMs) => seg.montageStartMs + (plainDateTimeMs - from);
    const cuts = new Set<number>([from, to]);
    for (const recording of recordings) {
      const recordingPlacement = place(recording.id)!;
      if (recordingPlacement.startPlainDateTimeMs > from && recordingPlacement.startPlainDateTimeMs < to)
        cuts.add(recordingPlacement.startPlainDateTimeMs);
      if (recordingPlacement.endPlainDateTimeMs > from && recordingPlacement.endPlainDateTimeMs < to)
        cuts.add(recordingPlacement.endPlainDateTimeMs);
    }
    const sorted = [...cuts].sort((a, b) => a - b);
    for (let index = 0; index + 1 < sorted.length; index++) {
      const cutPlainDateTimeMs = sorted[index]!;
      const nextCutPlainDateTimeMs = sorted[index + 1]!;
      const startFrame = toFrame(toMontageMs(cutPlainDateTimeMs));
      const endFrame = toFrame(toMontageMs(nextCutPlainDateTimeMs));
      if (endFrame <= startFrame) continue;
      // Between two cut points the same runs everywhere; the middle avoids edge cases exactly on the boundary.
      const mid = (cutPlainDateTimeMs + nextCutPlainDateTimeMs) / 2;
      const running = recordings.filter((recording) => isCovering(recording, mid));
      const videos = running
        .filter((recording) => recording.kind === "video")
        .sort((a, b) => place(a.id)!.startPlainDateTimeMs - place(b.id)!.startPlainDateTimeMs)
        .slice(0, MAX_TILES);
      const audioOnly = running.filter((recording) => recording.kind === "audio");
      // Main source: the audio recording of the reference device, otherwise the longest audio recording, otherwise the
      // first video.
      const mainAudio =
        audioOnly.find((recording) => recording.deviceId === refDevice) ??
        audioOnly.toSorted((a, b) => getPlacementLength(place(b.id)!) - getPlacementLength(place(a.id)!))[0] ??
        videos[0];
      const sounding = running.filter((recording) => recording.kind === "audio" || recording.kind === "video");
      const audios = mainAudio ? [mainAudio, ...sounding.filter((recording) => recording !== mainAudio)] : sounding;
      const toMediaRef = (source: Source): MediaRef => ({
        source,
        fromMediaMs: cutPlainDateTimeMs - place(source.id)!.startPlainDateTimeMs,
        label: formatSourceName(source),
      });
      shots.push({
        startFrame,
        endFrame,
        kind: seg.kind === "episode" ? "episode" : "gap",
        startPlainDateTimeMs: cutPlainDateTimeMs,
        title: !sessionTranscript.episodes
          ? ""
          : seg.kind === "episode"
            ? `Episode ${seg.episode.index}`
            : seg.tail
              ? "Nachlauf"
              : "Zwischenzeit",
        body: "",
        videos: videos.map(toMediaRef),
        audios: audios.map(toMediaRef),
      });
    }
  }
  // Make gapless (rounding): every shot ends where the next begins.
  shots.sort((a, b) => a.startFrame - b.startFrame);
  for (let index = 0; index + 1 < shots.length; index++) shots[index]!.endFrame = shots[index + 1]!.startFrame;
  return shots.filter((shot) => shot.endFrame > shot.startFrame);
}

const getPlacementLength = (placement: Placement) => placement.endPlainDateTimeMs - placement.startPlainDateTimeMs;

/** One audio track of its own per device in the montage video. */
export interface DeviceTrack {
  deviceId: Id;
  /** Name of the track as players show it: the device, e.g. “Audiorekorder ZOOM”. */
  title: string;
  /** Short labels of this device's recordings in the montage, e.g. ["A-01", "A-02"]. */
  labels: string[];
}

/**
 * Devices with audio in the montage, in track order: the reference device first, then as in the session.
 * Whether a video file really has audio only ffprobe knows; here every audio and video source counts.
 */
export function getDeviceTracks(
  sessionTranscript: SessionTranscript,
  shots: MontageShot[] = planShots(sessionTranscript),
): DeviceTrack[] {
  const sounding = new Map<Id, Set<string>>();
  for (const shot of shots)
    for (const audio of shot.audios) {
      const id = audio.source.deviceId;
      if (!id) continue;
      if (!sounding.has(id)) sounding.set(id, new Set());
      sounding.get(id)!.add(audio.source.label);
    }
  return sessionTranscript.input.devices
    .filter((device) => sounding.has(device.id))
    .toSorted((a, b) => Number(b.isReference) - Number(a.isReference))
    .map((device) => ({ deviceId: device.id, title: device.label, labels: [...sounding.get(device.id)!].sort() }));
}

/** Name of the first audio track, depending on the mix. */
export function formatMixTrackTitle(audioMix: "all" | "main" = "all"): string {
  return audioMix === "main" ? "Hauptquelle" : "Mischung aller Geräte";
}

/** Header of the overlays; the montage ID in short form, as it appears in the video (`montageVideoId`). */
export function getOverlayHeader(sessionTranscript: SessionTranscript): OverlayHeader {
  const header = sessionTranscript.header;
  return {
    title: header.title,
    date: header.date,
    montageId: header.montageVideoId,
    montageModeLabel: header.montageModeLabel,
  };
}

/** Overlay at a position in a shot (ms from the start of the shot); `fps` as when planning the shots. */
function getOverlayFrameAt(shot: MontageShot, offsetMs: number, fps: number): OverlayFrame {
  const toOverlayMedia = (mediaRef: MediaRef): OverlayMedia => ({
    label: mediaRef.label,
    fileName: mediaRef.source.fileName,
    atMediaMs: mediaRef.fromMediaMs + offsetMs,
  });
  const shown = new Set(shot.videos.map((video) => video.source.id));
  return {
    montageMs: shot.startFrame * getFrameDurationMs(fps) + offsetMs,
    plainDateTimeMs: shot.kind === "card" ? shot.startPlainDateTimeMs : shot.startPlainDateTimeMs + offsetMs,
    kind: shot.kind,
    title: shot.title,
    body: shot.body,
    tiles: shot.videos.map(toOverlayMedia),
    sounds: shot.audios.filter((audio) => !shown.has(audio.source.id)).map(toOverlayMedia),
  };
}

/** One overlay per started second of the shot: the video does not show the time of day finer than per second. */
function getOverlayFrames(shot: MontageShot, fps: number): OverlayFrame[] {
  // Computed in whole frames: (f1 − f0) · 1000 / fps would yield 1000.0000000000002 ms for 30 frames at 30 frames/s.
  const seconds = Math.ceil((shot.endFrame - shot.startFrame) / fps);
  return Array.from({ length: seconds }, (_, second) => getOverlayFrameAt(shot, second * 1000, fps));
}

export interface MontageVideoOptions {
  /** Working folder of the export; renderMontage creates the subfolder `montage` for intermediate files in it. */
  workDir: string;
  /** Draws the overlays; without it the video is created without text. */
  overlay?: OverlayRenderer;
  /** Progress in seconds of montage. */
  onProgress?: (done: number, total: number) => void;
  /** Where the montage currently is (issue #199): first unfinished segment and its time of day. */
  onPosition?: (at: MontagePosition) => void;
  /**
   * Folder for finished segments. Whatever has not changed since the last export is
   * taken over instead of rendered again. Segments no longer needed are deleted afterwards.
   */
  cacheDir?: string;
  /** Audio: all running devices on top of each other (default) or only the main source. */
  audioMix?: "all" | "main";
  /**
   * Additionally one audio track of its own per device after the mix (see deviceTracks). Only if at least two devices
   * have audio; otherwise the device track would be the same as track 1.
   */
  deviceTracks?: boolean;
  /** How many segments at the same time; default: one core stays free, at most 4. */
  parallel?: number;
  /** Resolution and frame rate (issue #250); default 1280 × 720 at 25 frames/s. */
  format?: MontageFormat;
  /** What is done to the sound per source (`getAppliedVolume`); if a source is missing, its audio stays unchanged. */
  appliedVolumes?: Map<string, AppliedVolume | null>;
  /**
   * Cancel: running ffmpeg processes are terminated, renderMontage throws an AbortError.
   * Already finished segments stay in the cache (cacheDir) and are taken over next time.
   */
  signal?: AbortSignal;
}

/**
 * Position of the running montage for display (issue #199). Segments are created in parallel; the first one that is not
 * finished yet is reported, because up to there the video exists completely.
 */
export interface MontagePosition {
  /** Segment from 1 and number of segments. */
  part: number;
  parts: number;
  /** Date and time at the session's place at this position and at the end of the montage (`PlainDateTimeMs`). */
  plainDateTimeMs: PlainDateTimeMs;
  endPlainDateTimeMs: PlainDateTimeMs;
}

/** Longer shots are split into segments of this length (in seconds): renderable in parallel, fine progress. */
const CHUNK_S = 60;
/** Increase when the look or structure of the segments changes, so old ones are not reused. */
const LOOK_VERSION = 6;

/** Splits shots into segments of at most `CHUNK_S` seconds; time of day and positions in the files move along. */
function splitIntoChunks(shots: MontageShot[], fps: number): MontageShot[] {
  const most = CHUNK_S * fps;
  return shots.flatMap((shot) => {
    const out: MontageShot[] = [];
    for (let startFrame = shot.startFrame; startFrame < shot.endFrame; startFrame += most) {
      const skippedMs = (startFrame - shot.startFrame) * getFrameDurationMs(fps);
      out.push({
        ...shot,
        startFrame,
        endFrame: Math.min(shot.endFrame, startFrame + most),
        startPlainDateTimeMs: shot.kind === "card" ? shot.startPlainDateTimeMs : shot.startPlainDateTimeMs + skippedMs,
        videos: shot.videos.map((video) => ({ ...video, fromMediaMs: video.fromMediaMs + skippedMs })),
        audios: shot.audios.map((audio) => ({ ...audio, fromMediaMs: audio.fromMediaMs + skippedMs })),
      });
    }
    return out;
  });
}

/**
 * Simple queue: at most n tasks at the same time. If one fails or is cancelled,
 * no new one starts, and onError learns of it immediately (renderMontage uses that to cancel the running ones).
 * Running ones are still awaited, then the first error comes.
 */
async function runInPool<T>(
  items: T[],
  limit: number,
  work: (item: T, index: number) => Promise<void>,
  signal?: AbortSignal,
  onError?: (failure: unknown) => void,
): Promise<void> {
  let next = 0;
  let failed = false;
  const workers = Array.from({ length: Math.max(1, Math.min(limit, items.length)) }, async () => {
    while (next < items.length && !failed) {
      signal?.throwIfAborted();
      const index = next++;
      await work(items[index]!, index).catch((failure: unknown) => {
        failed = true;
        onError?.(failure);
        throw failure;
      });
    }
  });
  const settled = await Promise.allSettled(workers);
  const error = settled.find((workerResult) => workerResult.status === "rejected");
  if (error) throw error.reason;
}

/**
 * Puts the stills of a segment without video in place: the encoder gets `stills` frames back to back (each 1/`fps` s),
 * this bitstream filter then stretches the times to one second per frame. The last frame only stands until the segment
 * ends after `frameCount` frames of 1/`fps` s. That way the segment has exactly the length it would have with `fps`
 * frames per second, and the audio stays on the frame exactly to the sample.
 *
 * The decoding time (DTS) keeps its distance to the presentation time instead of being stretched too: libx264 writes it
 * two frames earlier, and stretched that would be two seconds by which the track would come out too short at the end.
 * This works because these segments have no reordered frames (every second frame is a keyframe).
 */
function getStillTimes(stills: number, frameCount: number, fps: number): string[] {
  const last = frameCount - (stills - 1) * fps;
  const duration = `if(lt(N\\,${stills - 1})\\,DURATION*${fps}\\,DURATION*${last})`;
  return ["-bsf:v", `setts=pts=PTS*${fps}:dts=PTS*${fps}-(PTS-DTS):duration=${duration}`];
}

/** What is in the finished video, as far as other outputs need it (the viewer). */
export interface MontageResult {
  /** Audio tracks in their order; track 1 is the mix, then one per device. */
  audioTracks: { title: string; deviceId?: Id }[];
}

/**
 * Renders the montage video to `outFile`. Image and audio are created side by side: the image segments in parallel
 * (each with a key from everything that determines its look, in the cache), the audio once per track over the whole
 * length. On cancellation or error no half file is left in `outFile`.
 */
export async function renderMontage(
  sessionTranscript: SessionTranscript,
  outFile: string,
  options: MontageVideoOptions,
): Promise<MontageResult> {
  const outer = options.signal;
  outer?.throwIfAborted();
  const started = performance.now();
  // If a part fails (a segment or the audio), `inner` terminates all other ffmpeg processes
  // instead of letting them finish (issue #136). The first real error is reported.
  const inner = new AbortController();
  const signal = outer ? AbortSignal.any([outer, inner.signal]) : inner.signal;
  let firstError: unknown = null;
  const fail = (error: unknown) => {
    if (firstError === null && !outer?.aborted) firstError = error;
    inner.abort();
  };
  const dir = join(options.workDir, "montage");
  await mkdir(dir, { recursive: true });
  // Shots for the audio (whole length), segments (`parts`, at most one minute) for the image.
  const format = options.format ?? DEFAULT_FORMAT;
  const fps = format.fps;
  const oneFrameMs = getFrameDurationMs(fps);
  const layout = getMontageLayout(format);
  const shots = planShots(sessionTranscript, fps);
  const parts = splitIntoChunks(shots, fps);
  const header = getOverlayHeader(sessionTranscript);
  const enc = await findVideoEncoder(format);
  const cacheDir = options.cacheDir ?? join(dir, "abschnitte");
  await mkdir(cacheDir, { recursive: true });
  // One core stays free for the UI and the audio. More than four at the same time brings nothing: by then at the latest
  // the encoder is saturated (measured for issue #249; with VideoToolbox already at three).
  const parallel = options.parallel ?? Math.max(1, Math.min(4, availableParallelism() - 1));

  // Files in the cache that this export needs; everything else is deleted at the end.
  const used = new Set<string>();
  // Identifier of an original file for the keys: path, size, modification time (fast, without reading the file).
  const getFileId = async (path: string) => {
    const stats = await stat(path);
    return `${path}|${stats.size}|${stats.mtimeMs}`;
  };

  // Which audio sources per shot: all running ones on top of each other or only the main source.
  // Videos without an audio track drop out (checked once per file).
  const soundCache = new Map<string, Promise<boolean>>();
  const hasSound = (source: Source) => {
    if (source.kind === "audio") return Promise.resolve(true);
    let got = soundCache.get(source.originalPath);
    if (!got) {
      got = probeMedia(source.originalPath, { signal }).then(
        (pr) => pr.hasAudio,
        (error: unknown) => {
          // Not readable: continue without audio. Cancelled: do not remember as “without audio”, but cancel.
          if (signal?.aborted) throw error;
          return false;
        },
      );
      soundCache.set(source.originalPath, got);
    }
    return got;
  };
  const getShotAudio = async (shot: MontageShot) => {
    const wanted = options.audioMix === "main" ? shot.audios.slice(0, 1) : shot.audios;
    const ok = await Promise.all(wanted.map((audio) => hasSound(audio.source)));
    return wanted.filter((_, index) => ok[index]);
  };

  // Audio alongside: per shot PCM with exact length, then AAC in parts at the same time (`aac-parts.ts`), across all
  // audio tracks together at most as many parts as there are cores (at most eight). Unchanged:
  // from the cache.
  const audioSlot = createLimiter(Math.max(2, Math.min(8, availableParallelism())));
  const RAW = ["-f", "s16le", "-c:a", "pcm_s16le"];
  // A track is made from the audio sources per shot (sounds[i]); several sources are added at equal loudness.
  const renderTrack = async (tag: string, sounds: MediaRef[][], bitrate: string): Promise<string> => {
    const audioKey = createHash("sha1")
      .update(
        JSON.stringify(
          await Promise.all(
            shots.map(async (shot, index) => [
              shot.endFrame - shot.startFrame,
              await Promise.all(
                sounds[index]!.map(async (audio) => [
                  await getFileId(audio.source.originalPath),
                  audio.fromMediaMs,
                  options.appliedVolumes?.get(audio.source.id) ?? null,
                ]),
              ),
            ]),
          ),
        ) + bitrate,
      )
      .digest("hex");
    const cached = join(cacheDir, `audio-${audioKey}.m4a`);
    used.add(basename(cached));
    if (await isFilePresent(cached)) {
      log("montage", `audio from the cache: ${cached}`);
      return cached;
    }
    log("montage", `mixes audio anew: ${cached}`);
    const aList: string[] = [];
    for (const [shotIndex, shot] of shots.entries()) {
      signal?.throwIfAborted();
      const durS = ((shot.endFrame - shot.startFrame) * oneFrameMs) / 1000;
      const aOut = join(dir, `${tag}-${shotIndex}.pcm`);
      const samples = Math.round(durS * RATE);
      // Exactly as long as the shot's image to the sample: pad audio that is too short with silence, cut audio that is
      // too long.
      const fit = `apad,atrim=end_sample=${samples}`;
      const source = sounds[shotIndex]!;
      if (!source.length) {
        await runFFmpeg(
          ["-f", "lavfi", "-i", `anullsrc=r=${RATE}:cl=stereo`, "-af", `atrim=end_sample=${samples}`, ...RAW, aOut],
          signal,
        );
      } else {
        // Several devices on top of each other: added at equal loudness, a limiter catches peaks.
        const args: string[] = [];
        const filters: string[] = [];
        for (const [audioIndex, audio] of source.entries()) {
          args.push(
            "-ss",
            (audio.fromMediaMs / 1000).toFixed(3),
            "-t",
            durS.toFixed(3),
            "-i",
            audio.source.originalPath,
          );
          const volumeFilter = getAppliedVolumeFFmpegFilter(options.appliedVolumes?.get(audio.source.id) ?? null);
          filters.push(
            `[${audioIndex}:a]aresample=${RATE},aformat=sample_fmts=fltp:channel_layouts=stereo${volumeFilter ? `,${volumeFilter}` : ""}[a${audioIndex}]`,
          );
        }
        const mix =
          source.length > 1
            ? `${source.map((_, audioIndex) => `[a${audioIndex}]`).join("")}amix=inputs=${source.length}:normalize=0:duration=longest,alimiter=limit=0.95,`
            : "[a0]";
        filters.push(`${mix}aformat=sample_fmts=s16:channel_layouts=stereo,${fit}[out]`);
        await runFFmpeg([...args, "-filter_complex", filters.join(";"), "-map", "[out]", ...RAW, aOut], signal);
      }
      aList.push(aOut);
    }
    const m4a = join(dir, `${tag}.m4a`);
    await encodeAacParts({ pcmFiles: aList, rate: RATE, bitrate, out: m4a, dir, tag, slot: audioSlot, signal });
    await moveFile(m4a, cached);
    for (const pcmFile of aList) await rm(pcmFile, { force: true });
    return cached;
  };

  // Track 1: mix or main source. Plus, if wanted, one track per device. All tracks at the same time, and each in parts:
  // the AAC encoder uses only one core and manages about 50 to 110 times real time. Rendered one after the other and in
  // one piece, a long export waited for the audio at the end (issue #249).
  const devices = options.deviceTracks ? getDeviceTracks(sessionTranscript, shots) : [];
  const audioDone = (async () => {
    const all = await Promise.all(
      shots.map(async (shot) => {
        const ok = await Promise.all(shot.audios.map((audio) => hasSound(audio.source)));
        return shot.audios.filter((_, index) => ok[index]);
      }),
    );
    const withSound = devices.filter((device) =>
      all.some((list) => list.some((audio) => audio.source.deviceId === device.deviceId)),
    );
    const [mix, ...files] = await Promise.all([
      renderTrack("a", await Promise.all(shots.map(getShotAudio)), `${MIX_KBPS}k`),
      ...(withSound.length >= 2 ? withSound : []).map((deviceTrack, trackIndex) =>
        renderTrack(
          `g${trackIndex}`,
          all.map((list) => list.filter((audio) => audio.source.deviceId === deviceTrack.deviceId)),
          `${DEVICE_TRACK_KBPS}k`,
        ),
      ),
    ]);
    log("montage", `audio done after ${logSince(started)}`);
    return { mix: mix!, perDevice: files.map((file, trackIndex) => ({ track: withSound[trackIndex]!, file })) };
  })();
  // If the audio fails, terminate everything right away; the error comes when joining or in the catch below.
  audioDone.catch(fail);

  try {
    const totalS = Math.round((shots.at(-1)?.endFrame ?? 0) / fps);
    const doneFrames = new Map<number, number>();
    const last = parts.at(-1);
    // In cards the clock stands still (see `getOverlayFrames`); only otherwise it runs on with the frames.
    const getPlainDateTimeMsAt = (shot: MontageShot, frames: number) =>
      shot.kind === "card" ? shot.startPlainDateTimeMs : shot.startPlainDateTimeMs + frames * oneFrameMs;
    const endPlainDateTimeMs = last ? getPlainDateTimeMsAt(last, last.endFrame - last.startFrame) : 0;
    const report = () => {
      let doneCount = 0;
      for (const frames of doneFrames.values()) doneCount += frames;
      // Report the position before the progress: whoever passes on both together thus has the new position with the
      // progress.
      const unfinishedIndex = parts.findIndex(
        (part, partIndex) => (doneFrames.get(partIndex) ?? 0) < part.endFrame - part.startFrame,
      );
      const openPart = parts[unfinishedIndex];
      if (openPart)
        options.onPosition?.({
          part: unfinishedIndex + 1,
          parts: parts.length,
          plainDateTimeMs: getPlainDateTimeMsAt(openPart, doneFrames.get(unfinishedIndex) ?? 0),
          endPlainDateTimeMs: endPlainDateTimeMs,
        });
      options.onProgress?.(Math.min(totalS, Math.round(doneCount / fps)), totalS);
    };
    report();

    const vFiles: string[] = [];

    await runInPool(
      parts,
      parallel,
      async (part, partIndex) => {
        const frameCount = part.endFrame - part.startFrame;
        const durS = (frameCount * oneFrameMs) / 1000;
        const frames = options.overlay ? getOverlayFrames(part, fps) : null;
        const key = createHash("sha1")
          .update(
            JSON.stringify({
              v: LOOK_VERSION,
              enc,
              frameCount,
              kind: part.kind,
              videos: await Promise.all(
                part.videos.map(async (video) => ({
                  id: await getFileId(video.source.originalPath),
                  fromMediaMs: video.fromMediaMs,
                })),
              ),
              // The position in the video does not belong to the image: segments stay valid if something changes before
              // them.
              frames: frames?.map(({ montageMs: _montageMs, ...withoutPosition }) => withoutPosition),
              header: frames ? header : null,
              // The frame rate is already part of `frameCount` and the positions; the size is not. In the default
              // format the format is left out of the key, so segments from before issue #250 stay valid.
              ...(isDefaultFormat(format) ? {} : { format }),
            }),
          )
          .digest("hex");
        const vOut = join(cacheDir, `${key}.mp4`);
        vFiles[partIndex] = vOut;
        used.add(`${key}.mp4`);
        const what = `segment ${partIndex + 1}/${parts.length} (${durS.toFixed(1)} s, ${part.videos.length} ${part.videos.length === 1 ? "video" : "videos"})`;
        if (await isFilePresent(vOut)) {
          log("montage", `${what} from the cache: ${vOut}`);
          doneFrames.set(partIndex, frameCount);
          report();
          return;
        }

        log(
          "montage",
          `${what} is being rendered: ${part.videos.map((video) => video.source.originalPath).join(", ") || "overlays only"}`,
        );
        const pdir = join(dir, `p${partIndex}`);
        await mkdir(pdir, { recursive: true });
        // Without video the image changes at most once per second (the time of day): then only one frame per second is
        // created too, which stands for one second in the finished video (issue #249). Encoding 24 of 25 frames that
        // show nothing new used to cost most of the computing time of these segments, and with the hardware encoder
        // (VideoToolbox) throughput that the segments with video lacked.
        // The stills go through ffmpeg back to back as if they were `fps` per second: that way the encoder gets the
        // same settings as in the segments with video. `getStillTimes` moves them to their place in the video.
        const still = part.videos.length === 0;
        // Started seconds counted in whole frames (see `getOverlayFrames`), not from the rounded duration.
        const stills = Math.ceil(frameCount / fps);
        const srcDur = still ? ((stills + 1) / fps).toFixed(3) : (stills + 1).toString();
        const args: string[] = [
          "-f",
          "lavfi",
          "-i",
          `color=c=0x10171b:s=${layout.width}x${layout.height}:r=${fps}:d=${srcDur}`,
        ];
        const filters: string[] = [];
        let last = "[0:v]";
        let input = 1;
        // Simultaneous videos side by side, each fitted into its cell.
        const tiles = getVideoTiles(part.videos.length, layout);
        for (const [tileIndex, video] of part.videos.entries()) {
          const box = tiles[tileIndex]!;
          args.push("-hwaccel", "auto", "-ss", (video.fromMediaMs / 1000).toFixed(3), "-t", durS.toFixed(3));
          args.push("-i", video.source.originalPath);
          filters.push(
            `[${input}:v]fps=${fps},scale=${box.width}:${box.height}:force_original_aspect_ratio=decrease:force_divisible_by=2,setsar=1[v${input}]`,
            `${last}[v${input}]overlay=x=${box.x}+(${box.width}-overlay_w)/2:y=${box.y}+(${box.height}-overlay_h)/2:eof_action=pass[b${input}]`,
          );
          last = `[b${input}]`;
          input++;
        }
        if (options.overlay && frames) {
          const pngs = await options.overlay(header, frames, format);
          signal?.throwIfAborted();
          await Promise.all(
            pngs.map((png, pngIndex) => writeFile(join(pdir, `o${String(pngIndex).padStart(5, "0")}.png`), png)),
          );
          args.push("-framerate", String(still ? fps : 1), "-i", join(pdir, "o%05d.png"));
          filters.push(
            // First convert into the overlay's format, then multiply: otherwise ffmpeg converts the same image 25
            // times.
            still ? `[${input}:v]null[o${input}]` : `[${input}:v]format=yuva420p,fps=${fps}[o${input}]`,
            `${last}[o${input}]overlay=0:0:eof_action=repeat[b${input}]`,
          );
          last = `[b${input}]`;
          input++;
        }
        filters.push(
          `${last}format=yuv420p,trim=${still ? `end_frame=${stills}` : `duration=${durS.toFixed(3)}`}[out]`,
        );
        const segmentVideoPath = join(pdir, "v.mp4");
        const full = [
          ...args,
          "-filter_complex",
          filters.join(";"),
          "-map",
          "[out]",
          "-frames:v",
          String(still ? stills : frameCount),
          "-r",
          String(fps),
          ...enc,
          // Every two seconds a frame players can jump to, with and without video.
          "-g",
          String(still ? 2 : fps * 2),
          ...(still ? getStillTimes(stills, frameCount, fps) : []),
          "-an",
          segmentVideoPath,
        ];
        // ffmpeg reports the time before the stills are stretched (`getStillTimes`): there every frame counts `fps`
        // times.
        const reportProgress = (writtenMs: number) => {
          doneFrames.set(partIndex, Math.min(frameCount, Math.round(writtenMs / oneFrameMs) * (still ? fps : 1)));
          report();
        };
        // Several segments run at the same time: each remembers whether it started with hardware decoding.
        const withHwaccel = hwaccel && part.videos.length > 0;
        try {
          await runFFmpegWithProgress(withHwaccel ? full : removeHwaccel(full), reportProgress, signal);
        } catch (error) {
          // Cancelled (also because another segment or the audio failed) or without anyway: report the error.
          if (!withHwaccel || signal?.aborted || !(error instanceof ToolError)) throw error;
          // Otherwise once without hardware decoding, also after a stall (hanging driver). If that was not the cause,
          // this run fails too, and its error names the reason without the drivers' messages.
          log("montage", `${what}: failed with hardware decoding (${error.message}), rendering again without`);
          doneFrames.set(partIndex, 0);
          report();
          await runFFmpegWithProgress(removeHwaccel(full), reportProgress, signal);
          if (hwaccel) log("montage", "hardware decoding does not work here, switched off until restart");
          hwaccel = false;
        }
        await moveFile(segmentVideoPath, vOut);
        // Cleanup must not make the export fail: on macOS rm occasionally reports ENOTEMPTY
        // when the system is still creating or releasing files in the folder. The working folder is removed at the end
        // anyway.
        await rm(pdir, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 }).catch(() => {});
        doneFrames.set(partIndex, frameCount);
        report();
      },
      signal,
      fail,
    );

    // The length is stated explicitly: the next segment begins exactly after `f1 - f0` frames, also where a segment
    // consists of stills or an encoder records the duration of the last frame differently.
    await writeFile(
      join(dir, "v.txt"),
      vFiles
        .map((videoFile, index) => {
          const durS = ((parts[index]!.endFrame - parts[index]!.startFrame) * oneFrameMs) / 1000;
          return `file '${videoFile.replace(/'/g, "'\\''")}'\nduration ${durS.toFixed(6)}`;
        })
        .join("\n"),
    );
    await writeFile(join(dir, "meta.txt"), formatChapterFile(sessionTranscript));
    log("montage", `segments done after ${logSince(started)}`);
    const audio = await audioDone;
    signal?.throwIfAborted();
    // Track 1 carries the mix and is the default; the device tracks follow, not marked as default.
    const tracks = [
      { file: audio.mix, title: formatMixTrackTitle(options.audioMix) },
      ...audio.perDevice.map((deviceAudio) => ({ file: deviceAudio.file, title: deviceAudio.track.title })),
    ];
    const meta = 1 + tracks.length;
    // If the montage ends without video, its last still stands until the end. Older ffmpeg versions (6.x) read the
    // duration of this one frame wrongly from the segment; it is therefore stated explicitly once more here. Computed
    // via the decoding time: the MP4 muxer takes as track length last DTS plus duration, minus first DTS. libx264 of
    // some builds (e.g. from Homebrew and choco) puts the DTS one frame before the PTS, but a segment of only one still
    // does not; if the montage begins like that, the image track computed with PTS would come out one frame too short.
    // Where DTS and PTS are equal everywhere (the app's ffmpeg), nothing changes.
    const tail = parts.at(-1);
    const packets = parts.reduce(
      (frameSum, part) =>
        frameSum +
        (part.videos.length ? part.endFrame - part.startFrame : Math.ceil((part.endFrame - part.startFrame) / fps)),
      0,
    );
    const lastStill =
      tail && !tail.videos.length
        ? [
            "-bsf:v",
            `setts=pts=PTS:dts=DTS:duration=if(eq(N\\,${packets - 1})\\,${(tail.endFrame / fps).toFixed(6)}/TB-DTS+STARTDTS\\,DURATION)`,
          ]
        : [];
    log("montage", `joins ${vFiles.length} segments and ${tracks.length} audio tracks: ${outFile}`);
    // Cancelled or failed: do not leave a half video file in the export folder.
    await runFFmpeg(
      [
        "-f",
        "concat",
        "-safe",
        "0",
        "-i",
        join(dir, "v.txt"),
        ...tracks.flatMap((track) => ["-i", track.file]),
        "-i",
        join(dir, "meta.txt"),
        "-map",
        "0:v",
        ...tracks.flatMap((_, trackIndex) => ["-map", `${trackIndex + 1}:a`]),
        ...tracks.flatMap((track, trackIndex) => [
          `-metadata:s:a:${trackIndex}`,
          `title=${track.title}`,
          `-metadata:s:a:${trackIndex}`,
          `handler_name=${track.title}`,
          `-disposition:a:${trackIndex}`,
          trackIndex === 0 ? "default" : "0",
        ]),
        "-map_metadata",
        String(meta),
        "-map_chapters",
        String(meta),
        "-c",
        "copy",
        ...lastStill,
        "-movflags",
        "+faststart",
        outFile,
      ],
      signal,
    ).catch(async (error: unknown) => {
      // On Windows the ffmpeg process that just ended still keeps the file open briefly: try several times,
      // and a cleanup error must not mask the actual error (e.g. the cancellation).
      await rm(outFile, { force: true, maxRetries: 10, retryDelay: 100 }).catch(() => {});
      throw error;
    });
    // Clean up the cache: keep only what this export needed.
    for (const fileName of await readdir(cacheDir)) {
      if (used.has(fileName)) continue;
      log("montage", `cleans up cache: ${join(cacheDir, fileName)}`);
      await rm(join(cacheDir, fileName), { force: true });
    }
    // Last used: determines when pruneMontageCache removes the folder.
    const now = new Date();
    await utimes(cacheDir, now, now);
    return {
      audioTracks: [
        { title: tracks[0]!.title },
        ...audio.perDevice.map((deviceAudio) => ({
          title: deviceAudio.track.title,
          deviceId: deviceAudio.track.deviceId,
        })),
      ],
    };
  } catch (errorWhileRendering) {
    // Only return once the audio is done too: afterwards exportSession deletes the working folder.
    inner.abort();
    await audioDone.catch(() => {});
    throw outer?.aborted ? errorWhileRendering : (firstError ?? errorWhileRendering);
  }
}

async function isFilePresent(path: string): Promise<boolean> {
  try {
    await stat(path);
    return true;
  } catch {
    return false;
  }
}

/** Chapters per episode and card (only with episodes), plus title and origin as metadata. */
function formatChapterFile(sessionTranscript: SessionTranscript): string {
  const escapeChapterText = (text: string) => text.replace(/[=;#\\\n]/g, (character) => `\\${character}`);
  const header = sessionTranscript.header;
  const lines = [
    ";FFMETADATA1",
    `title=${escapeChapterText(`${header.title} ${header.date}`)}`,
    `comment=${escapeChapterText(`Feldspur-Montage. Quellen: ${header.sources.join(", ")}. Zeitmarken im Einsatztranskript beziehen sich auf dieses Video.`)}`,
    `date=${escapeChapterText(header.date)}`,
  ];
  for (const segment of sessionTranscript.episodes ? getSessionSegments(sessionTranscript.plan) : []) {
    const title =
      segment.kind === "episode"
        ? `Episode ${segment.episode.index} · ${toPlainTimeString(segment.startPlainDateTimeMs)}–${toPlainTimeString(segment.endPlainDateTimeMs)}`
        : `Zwischentafel · ${toPlainTimeString(segment.startPlainDateTimeMs)}`;
    lines.push(
      "[CHAPTER]",
      "TIMEBASE=1/1000",
      `START=${Math.round(segment.montageStartMs)}`,
      `END=${Math.round(segment.montageStartMs + segment.montageMs)}`,
      `title=${escapeChapterText(title)}`,
    );
  }
  return `${lines.join("\n")}\n`;
}

/** This long a session's cache stays after its last export. */
const MONTAGE_CACHE_MAX_AGE_MS = toMilliseconds({ days: 30 });

/**
 * Remove caches of sessions that have not been exported for longer than `maxAgeMs`. Finished segments only speed up the
 * next export; otherwise about one montage video per session stays on disk permanently. Not already when a session is
 * deleted, because that can be undone. Returns the removed folders.
 */
export async function pruneMontageCache(
  root: string,
  { maxAgeMs = MONTAGE_CACHE_MAX_AGE_MS, now = Date.now() }: { maxAgeMs?: number; now?: number } = {},
): Promise<string[]> {
  const entries = await readdir(root, { withFileTypes: true }).catch(() => []);
  const removed: string[] = [];
  for (const entry of entries) {
    if (!entry.isDirectory()) continue;
    const dir = join(root, entry.name);
    const { mtimeMs } = await stat(dir);
    if (now - mtimeMs < maxAgeMs) continue;
    log("montage", `removes old cache: ${dir}`);
    await rm(dir, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 });
    removed.push(dir);
  }
  return removed;
}
