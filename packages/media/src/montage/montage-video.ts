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
 * Context: export of a session. `export-writers.ts` calls `renderMontage` with the
 * finished session transcript (`SessionTranscript`). The path inside: `planShots` splits the montage into shots
 * (`MontageShot`), `chunks` splits long shots into segments of at most one minute, each segment is rendered
 * individually and stored in the cache, at the end one ffmpeg run joins image, audio and chapters. The
 * `OverlayRenderer` is provided by the main process (`askRendererForOverlays` in
 * `apps/desktop/src/main/export/export-renderer-bridge.ts`); the UI draws them.
 * `planShots` is also the basis for the preview (`montage-preview.ts`), the Resolve edit list (`fcpxml.ts`) and the
 * viewer (`viewer/viewer-data.ts`); it stands in `montage-shots.ts`.
 */
import { DEVICE_TRACK_KBPS, MIX_KBPS } from "./montage-size.ts";
import {
  type DeviceTrack,
  type MediaRef,
  type MontageShot,
  getDeviceTracks,
  getFrameDurationMs,
  planShots,
  type MontageShotKind,
} from "./montage-shots.ts";
import { findVideoEncoder } from "./montage-encoder.ts";
import { createRenderWorkProgress } from "./montage-render-work.ts";
import { createHash } from "node:crypto";
import { mkdir, readdir, rm, stat, utimes, writeFile } from "node:fs/promises";
import { availableParallelism } from "node:os";
import { basename, join } from "node:path";
import { toPlainTimeString, getSessionSegments, type AppliedVolume, type Id, type Source } from "@feldspur/core";
import { encodeAacParts, createLimiter } from "./aac-parts.ts";
import { getAppliedVolumeFFmpegFilter } from "../analysis/index.ts";
import { log, logSince } from "../log.ts";
import { moveFile } from "../move-file.ts";
import { probeMedia } from "../import/index.ts";
import { runTool, STALL_MS, ToolError } from "../process.ts";
import { toMilliseconds, type PlainDateTimeMs } from "@feldspur/core/time";
import type { SessionTranscript } from "../session-transcript/index.shared.ts";
import {
  type AudioMixSetting,
  DEFAULT_FORMAT,
  getMontageLayout,
  getVideoTiles,
  type MontageFormat,
} from "./layout.shared.ts";

/** What stays the same for the whole montage (header). */
export interface OverlayHeader {
  title: string;
  /**
   * Matches video and session transcript to each other: the first two blocks of the montage ID, e.g. “FS-7KQ2-M9XD”.
   */
  montageId: string;
  montageModeLabel: string;
  /** Time zone of the session (IANA name): in it the day and time of day in the picture count. */
  timeZone: string;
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
  /** What kind of shot runs. */
  kind: MontageShotKind;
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

export interface MontageVideoOptions {
  /** Working folder of the export; renderMontage creates the subfolder `montage` for intermediate files in it. */
  workFolder: string;
  /** Draws the overlays; without it the video is created without text. */
  overlay?: OverlayRenderer;
  /**
   * Progress in work of rendering (`montage-render-work.ts`), without the segments taken from the cache; 0 of 0 if all
   * of them are.
   */
  onProgress?: (done: number, total: number) => void;
  /** Where the montage currently is (issue #199): first unfinished segment and its time of day. */
  onPosition?: (at: MontagePosition) => void;
  /**
   * Folder for finished segments. Whatever has not changed since the last export is
   * taken over instead of rendered again. Segments no longer needed are deleted afterwards.
   */
  cacheFolder?: string;
  /** Audio: all running devices on top of each other (default) or only the main source. */
  audioMixSetting?: AudioMixSetting;
  /**
   * Additionally one audio track of its own per device after the mix (see deviceTracks). Only if at least two devices
   * have audio; otherwise the device track would be the same as track 1.
   */
  deviceTracks?: boolean;
  /** How many segments at the same time; default: one core stays free, at most 4. */
  parallel?: number;
  /** Resolution, frame rate and quality level; default 1280 × 720 at 25 frames/s, balanced. */
  format?: MontageFormat;
  /** What is done to the sound per source (`getAppliedVolume`); if a source is missing, its audio stays unchanged. */
  appliedVolumes?: Map<string, AppliedVolume | null>;
  /**
   * Cancel: running ffmpeg processes are terminated, renderMontage throws an AbortError.
   * Already finished segments stay in the cache (cacheFolder) and are taken over next time.
   */
  abortSignal?: AbortSignal;
}

/**
 * Position of the running montage for display (issue #199). Segments are created in parallel; the first one that is not
 * finished yet is reported, because up to there the video exists completely.
 */
export interface MontagePosition {
  /** Segment from 1 and number of segments. */
  renderSegmentNumber: number;
  renderSegmentCount: number;
  /** Date and time at the session's place at this position and at the end of the montage (`PlainDateTimeMs`). */
  plainDateTimeMs: PlainDateTimeMs;
  endPlainDateTimeMs: PlainDateTimeMs;
}

/** What is in the finished video, as far as other files of the export need it (the viewer). */
export interface MontageResult {
  /** Audio tracks in their order; track 1 is the mix, then one per device. */
  audioTracks: { title: string; deviceId?: Id }[];
  /**
   * How long rendering took, from the start to the joined file; null if a segment or an audio track came from the
   * cache, because then it says nothing about how long this computer takes.
   */
  renderDurationMs: number | null;
}

/** Sample rate of the audio in the montage video, in Hz. */
const RATE = 48_000;

/** Longer shots are split into segments of this length (in seconds): renderable in parallel, fine progress. */
const CHUNK_S = 60;
/** Increase when the look or structure of the segments changes, so old ones are not reused. */
export const LOOK_VERSION = 9;

/** This long a session's cache stays after its last export. */
const MONTAGE_CACHE_MAX_AGE_MS = toMilliseconds({ days: 30 });

/**
 * Hardware decoding of the videos (`-hwaccel auto`) as long as it works. Normally ffmpeg falls back to software by
 * itself; but the static ffmpeg on Linux lacks the devices without graphics driver libraries (libva, CUDA), and it
 * crashes. If a segment fails with hardware decoding and succeeds without, Feldspur renders without until restart.
 * Deliberately no pattern in the error output: the messages differ per system and driver (VAAPI, VideoToolbox, D3D11),
 * a crash often leaves none at all.
 */
let hwaccel = true;

/** Name of the first audio track, depending on the mix. */
export function formatMixTrackTitle(audioMixSetting: AudioMixSetting = "all"): string {
  return audioMixSetting === "main" ? "Hauptquelle" : "Mischung aller Geräte";
}

/** Header of the overlays; the montage ID in short form, as it appears in the video (`montageVideoId`). */
export function getOverlayHeader(sessionTranscript: SessionTranscript): OverlayHeader {
  const header = sessionTranscript.header;
  return {
    title: header.title,
    montageId: header.montageVideoId,
    montageModeLabel: header.montageModeLabel,
    timeZone: sessionTranscript.timelineInput.session.timeZone,
  };
}

/**
 * The audio tracks `renderMontage` gives the montage video with these options, without rendering: for a viewer next to
 * a video that stays in the folder. Reads the video files' headers (ffprobe).
 */
export async function planMontageAudioTracks(
  sessionTranscript: SessionTranscript,
  options: Pick<MontageVideoOptions, "audioMixSetting" | "deviceTracks" | "format" | "abortSignal">,
): Promise<MontageResult["audioTracks"]> {
  const mixTrack = { title: formatMixTrackTitle(options.audioMixSetting) };
  if (!options.deviceTracks) return [mixTrack];
  const shots = planShots(sessionTranscript, (options.format ?? DEFAULT_FORMAT).fps);
  const hasSound = createSoundCheck(options.abortSignal);
  const soundsByShot = await Promise.all(
    shots.map(async (shot) => {
      const areSounding = await Promise.all(shot.audios.map((audio) => hasSound(audio.source)));
      return shot.audios.filter((_, audioIndex) => areSounding[audioIndex]);
    }),
  );
  const deviceTracks = filterDeviceTracksWithSound(getDeviceTracks(sessionTranscript, shots), soundsByShot);
  return [mixTrack, ...deviceTracks.map(({ title, deviceId }) => ({ title, deviceId }))];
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
  const outer = options.abortSignal;
  outer?.throwIfAborted();
  const started = performance.now();
  // If a part fails (a segment or the audio), `inner` terminates all other ffmpeg processes
  // instead of letting them finish (issue #136). The first real error is reported.
  const inner = new AbortController();
  const abortSignal = outer ? AbortSignal.any([outer, inner.signal]) : inner.signal;
  let firstError: unknown = null;
  const fail = (error: unknown) => {
    if (firstError === null && !outer?.aborted) firstError = error;
    inner.abort();
  };
  const folder = join(options.workFolder, "montage");
  await mkdir(folder, { recursive: true });
  // Shots for the audio (whole length), segments (`parts`, at most one minute) for the image.
  const format = options.format ?? DEFAULT_FORMAT;
  const fps = format.fps;
  const oneFrameMs = getFrameDurationMs(fps);
  const layout = getMontageLayout(format);
  const shots = planShots(sessionTranscript, fps);
  const parts = splitIntoChunks(shots, fps);
  const header = getOverlayHeader(sessionTranscript);
  const enc = await findVideoEncoder(format);
  const cacheFolder = options.cacheFolder ?? join(folder, "abschnitte");
  await mkdir(cacheFolder, { recursive: true });
  // One core stays free for the UI and the audio. More than four at the same time brings nothing: by then at the latest
  // the encoder is saturated (measured for issue #249; with VideoToolbox already at three).
  const parallel = options.parallel ?? Math.max(1, Math.min(4, availableParallelism() - 1));

  // Whether something was taken from the cache: then the time this took is no measure for the next export.
  let isPartlyFromCache = false;
  // Files in the cache that this export needs; everything else is deleted at the end.
  const used = new Set<string>();
  // Identifier of an original file for the keys: path, size, modification time (fast, without reading the file).
  const getFileId = async (path: string) => {
    const stats = await stat(path);
    return `${path}|${stats.size}|${stats.mtimeMs}`;
  };

  const getPartPath = (partKey: string) => join(cacheFolder, `${partKey}.mp4`);
  // Key of a segment in the cache, from everything that determines its look.
  const getPartKey = async (part: MontageShot): Promise<string> => {
    const frameCount = part.endFrame - part.startFrame;
    const frames = options.overlay ? getOverlayFrames(part, fps) : null;
    return createHash("sha1")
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
          format,
        }),
      )
      .digest("hex");
  };

  // Which audio sources per shot: all running ones on top of each other or only the main source.
  // Videos without an audio track drop out (checked once per file).
  const hasSound = createSoundCheck(abortSignal);
  const getShotAudio = async (shot: MontageShot) => {
    const wanted = options.audioMixSetting === "main" ? shot.audios.slice(0, 1) : shot.audios;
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
    const cached = join(cacheFolder, `audio-${audioKey}.m4a`);
    used.add(basename(cached));
    if (await isFilePresent(cached)) {
      log("montage", `audio from the cache: ${cached}`);
      isPartlyFromCache = true;
      return cached;
    }
    log("montage", `mixes audio anew: ${cached}`);
    const aList: string[] = [];
    for (const [shotIndex, shot] of shots.entries()) {
      abortSignal?.throwIfAborted();
      const durS = ((shot.endFrame - shot.startFrame) * oneFrameMs) / 1000;
      const aOut = join(folder, `${tag}-${shotIndex}.pcm`);
      const samples = Math.round(durS * RATE);
      // Exactly as long as the shot's image to the sample: pad audio that is too short with silence, cut audio that is
      // too long.
      const fit = `apad,atrim=end_sample=${samples}`;
      const source = sounds[shotIndex]!;
      if (!source.length) {
        await runFFmpeg(
          ["-f", "lavfi", "-i", `anullsrc=r=${RATE}:cl=stereo`, "-af", `atrim=end_sample=${samples}`, ...RAW, aOut],
          abortSignal,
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
        await runFFmpeg([...args, "-filter_complex", filters.join(";"), "-map", "[out]", ...RAW, aOut], abortSignal);
      }
      aList.push(aOut);
    }
    const m4a = join(folder, `${tag}.m4a`);
    await encodeAacParts({ pcmFiles: aList, rate: RATE, bitrate, out: m4a, folder, tag, slot: audioSlot, abortSignal });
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
    const withSound = filterDeviceTracksWithSound(devices, all);
    const [mix, ...files] = await Promise.all([
      renderTrack("a", await Promise.all(shots.map(getShotAudio)), `${MIX_KBPS}k`),
      ...withSound.map((deviceTrack, trackIndex) =>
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
    const doneFrames = new Map<number, number>();
    const partKeys = await Promise.all(parts.map(getPartKey));
    // What lies in the cache takes no time: it counts as done from the start and not as work.
    const isPartCached = await Promise.all(partKeys.map((partKey) => isFilePresent(getPartPath(partKey))));
    for (const [partIndex, part] of parts.entries())
      if (isPartCached[partIndex]) doneFrames.set(partIndex, part.endFrame - part.startFrame);
    const renderWorkProgress = createRenderWorkProgress(
      parts.filter((_, partIndex) => !isPartCached[partIndex]),
      fps,
    );
    const noteDoneFrames = (part: MontageShot, partIndex: number, frameCount: number) => {
      doneFrames.set(partIndex, frameCount);
      renderWorkProgress.noteFrames(part, frameCount);
    };
    const last = parts.at(-1);
    // In cards the clock stands still (see `getOverlayFrames`); only otherwise it runs on with the frames.
    const getPlainDateTimeMsAt = (shot: MontageShot, frames: number) =>
      shot.kind === "card" ? shot.startPlainDateTimeMs : shot.startPlainDateTimeMs + frames * oneFrameMs;
    const endPlainDateTimeMs = last ? getPlainDateTimeMsAt(last, last.endFrame - last.startFrame) : 0;
    const report = () => {
      // Report the position before the progress: whoever passes on both together thus has the new position with the
      // progress.
      const unfinishedIndex = parts.findIndex(
        (part, partIndex) => (doneFrames.get(partIndex) ?? 0) < part.endFrame - part.startFrame,
      );
      const openPart = parts[unfinishedIndex];
      if (openPart)
        options.onPosition?.({
          renderSegmentNumber: unfinishedIndex + 1,
          renderSegmentCount: parts.length,
          plainDateTimeMs: getPlainDateTimeMsAt(openPart, doneFrames.get(unfinishedIndex) ?? 0),
          endPlainDateTimeMs: endPlainDateTimeMs,
        });
      const { done, total } = renderWorkProgress.getWorkMs();
      options.onProgress?.(done, total);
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
        const partKey = partKeys[partIndex]!;
        const vOut = getPartPath(partKey);
        vFiles[partIndex] = vOut;
        used.add(basename(vOut));
        const what = `segment ${partIndex + 1}/${parts.length} (${durS.toFixed(1)} s, ${part.videos.length} ${part.videos.length === 1 ? "video" : "videos"})`;
        if (isPartCached[partIndex]) {
          log("montage", `${what} from the cache: ${vOut}`);
          isPartlyFromCache = true;
          return;
        }

        log(
          "montage",
          `${what} is being rendered: ${part.videos.map((video) => video.source.originalPath).join(", ") || "overlays only"}`,
        );
        const partStarted = performance.now();
        const pdir = join(folder, `p${partIndex}`);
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
          abortSignal?.throwIfAborted();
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
          const writtenFrameCount = Math.round(writtenMs / oneFrameMs) * (still ? fps : 1);
          noteDoneFrames(part, partIndex, Math.min(frameCount, writtenFrameCount));
          report();
        };
        // Several segments run at the same time: each remembers whether it started with hardware decoding.
        const withHwaccel = hwaccel && part.videos.length > 0;
        try {
          await runFFmpegWithProgress(withHwaccel ? full : removeHwaccel(full), reportProgress, abortSignal);
        } catch (error) {
          // Cancelled (also because another segment or the audio failed) or without anyway: report the error.
          if (!withHwaccel || abortSignal?.aborted || !(error instanceof ToolError)) throw error;
          // Otherwise once without hardware decoding, also after a stall (hanging driver). If that was not the cause,
          // this run fails too, and its error names the reason without the drivers' messages.
          log("montage", `${what}: failed with hardware decoding (${error.message}), rendering again without`);
          noteDoneFrames(part, partIndex, 0);
          report();
          await runFFmpegWithProgress(removeHwaccel(full), reportProgress, abortSignal);
          if (hwaccel) log("montage", "hardware decoding does not work here, switched off until restart");
          hwaccel = false;
        }
        await moveFile(segmentVideoPath, vOut);
        // Cleanup must not make the export fail: on macOS rm occasionally reports ENOTEMPTY
        // when the system is still creating or releasing files in the folder. The working folder is removed at the end
        // anyway.
        await rm(pdir, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 }).catch(() => {});
        noteDoneFrames(part, partIndex, frameCount);
        renderWorkProgress.noteFinished(part, performance.now() - partStarted);
        report();
      },
      abortSignal,
      fail,
    );

    // The length is stated explicitly: the next segment begins exactly after `f1 - f0` frames, also where a segment
    // consists of stills or an encoder records the duration of the last frame differently.
    await writeFile(
      join(folder, "v.txt"),
      vFiles
        .map((videoFile, index) => {
          const durS = ((parts[index]!.endFrame - parts[index]!.startFrame) * oneFrameMs) / 1000;
          return `file '${videoFile.replace(/'/g, "'\\''")}'\nduration ${durS.toFixed(6)}`;
        })
        .join("\n"),
    );
    await writeFile(join(folder, "meta.txt"), formatChapterFile(sessionTranscript));
    log("montage", `segments done after ${logSince(started)}`);
    const audio = await audioDone;
    abortSignal?.throwIfAborted();
    // Track 1 carries the mix and is the default; the device tracks follow, not marked as default.
    const tracks = [
      { file: audio.mix, title: formatMixTrackTitle(options.audioMixSetting) },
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
    // Cancelled or failed: do not leave a half video file in the session's export folder.
    await runFFmpeg(
      [
        "-f",
        "concat",
        "-safe",
        "0",
        "-i",
        join(folder, "v.txt"),
        ...tracks.flatMap((track) => ["-i", track.file]),
        "-i",
        join(folder, "meta.txt"),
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
      abortSignal,
    ).catch(async (error: unknown) => {
      // On Windows the ffmpeg process that just ended still keeps the file open briefly: try several times,
      // and a cleanup error must not mask the actual error (e.g. the cancellation).
      await rm(outFile, { force: true, maxRetries: 10, retryDelay: 100 }).catch(() => {});
      throw error;
    });
    const renderDurationMs = isPartlyFromCache ? null : Math.round(performance.now() - started);
    // Clean up the cache: keep only what this export needed.
    for (const fileName of await readdir(cacheFolder)) {
      if (used.has(fileName)) continue;
      log("montage", `cleans up cache: ${join(cacheFolder, fileName)}`);
      await rm(join(cacheFolder, fileName), { force: true });
    }
    // Last used: determines when pruneMontageCache removes the folder.
    const now = new Date();
    await utimes(cacheFolder, now, now);
    return {
      audioTracks: [
        { title: tracks[0]!.title },
        ...audio.perDevice.map((deviceAudio) => ({
          title: deviceAudio.track.title,
          deviceId: deviceAudio.track.deviceId,
        })),
      ],
      renderDurationMs,
    };
  } catch (errorWhileRendering) {
    // Only return once the audio is done too: afterwards exportSession deletes the working folder.
    inner.abort();
    await audioDone.catch(() => {});
    throw outer?.aborted ? errorWhileRendering : (firstError ?? errorWhileRendering);
  }
}

/**
 * Chapters per episode and card (only with episodes), plus title and origin as metadata. By the montage ID in the
 * comment the HTML file recognizes its video (`grantTracks` in `viewer/runtime.ts`).
 */
export function formatChapterFile(sessionTranscript: SessionTranscript): string {
  const escapeChapterText = (text: string) => text.replace(/[=;#\\\n]/g, (character) => `\\${character}`);
  const header = sessionTranscript.header;
  const lines = [
    ";FFMETADATA1",
    `title=${escapeChapterText(`${header.title} ${header.date}`)}`,
    `comment=${escapeChapterText(`Feldspur-Montage, Montage-ID ${header.montageVideoId}. Quellen: ${header.sources.join(", ")}. Zeitmarken im Einsatztranskript beziehen sich auf dieses Video.`)}`,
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
    const folder = join(root, entry.name);
    const { mtimeMs } = await stat(folder);
    if (now - mtimeMs < maxAgeMs) continue;
    log("montage", `removes old cache: ${folder}`);
    await rm(folder, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 });
    removed.push(folder);
  }
  return removed;
}

function removeHwaccel(args: string[]) {
  return args.filter((arg, index) => arg !== "-hwaccel" && args[index - 1] !== "-hwaccel");
}

/** ffmpeg with progress: reports the output time already written in ms. */
async function runFFmpegWithProgress(
  args: string[],
  onWrittenMs: (writtenMs: number) => void,
  abortSignal?: AbortSignal,
): Promise<void> {
  let buffer = "";
  await runTool("ffmpeg", ["-hide_banner", "-loglevel", "error", "-nostats", "-progress", "pipe:1", "-y", ...args], {
    abortSignal,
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
async function runFFmpeg(args: string[], abortSignal?: AbortSignal): Promise<void> {
  await runTool("ffmpeg", ["-hide_banner", "-loglevel", "error", "-y", ...args], { abortSignal });
}

/** One overlay per started second of the shot: the video does not show the time of day finer than per second. */
function getOverlayFrames(shot: MontageShot, fps: number): OverlayFrame[] {
  // Computed in whole frames: (f1 − f0) · 1000 / fps would yield 1000.0000000000002 ms for 30 frames at 30 frames/s.
  const seconds = Math.ceil((shot.endFrame - shot.startFrame) / fps);
  return Array.from({ length: seconds }, (_, second) => getOverlayFrameAt(shot, second * 1000, fps));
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
  abortSignal?: AbortSignal,
  onError?: (failure: unknown) => void,
): Promise<void> {
  let next = 0;
  let failed = false;
  const workers = Array.from({ length: Math.max(1, Math.min(limit, items.length)) }, async () => {
    while (next < items.length && !failed) {
      abortSignal?.throwIfAborted();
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

/** Tells whether a source has sound: checked once per file; a file that cannot be read counts as without. */
function createSoundCheck(abortSignal?: AbortSignal): (source: Source) => Promise<boolean> {
  const soundCheckByOriginalPath = new Map<string, Promise<boolean>>();
  return (source) => {
    if (source.sourceKind === "audio") return Promise.resolve(true);
    let soundCheck = soundCheckByOriginalPath.get(source.originalPath);
    if (!soundCheck) {
      soundCheck = probeMedia(source.originalPath, { abortSignal }).then(
        (mediaProbe) => mediaProbe.hasAudio,
        (error: unknown) => {
          // Not readable: continue without audio. Cancelled: do not remember as “without audio”, but cancel.
          if (abortSignal?.aborted) throw error;
          return false;
        },
      );
      soundCheckByOriginalPath.set(source.originalPath, soundCheck);
    }
    return soundCheck;
  };
}

/**
 * The device tracks that go into the video: of the devices that sound in it, and only from two on, because with one
 * its track would repeat the mix.
 *
 * @param soundsByShot Per shot the recordings that really have sound.
 */
function filterDeviceTracksWithSound(deviceTracks: DeviceTrack[], soundsByShot: MediaRef[][]): DeviceTrack[] {
  const withSound = deviceTracks.filter((deviceTrack) =>
    soundsByShot.some((sounds) => sounds.some((sound) => sound.source.deviceId === deviceTrack.deviceId)),
  );
  return withSound.length >= 2 ? withSound : [];
}

async function isFilePresent(path: string): Promise<boolean> {
  try {
    await stat(path);
    return true;
  } catch {
    return false;
  }
}
