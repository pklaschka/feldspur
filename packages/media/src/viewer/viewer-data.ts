/**
 * The data the viewer's script works with (`ViewerData`): sections of the montage, audio tracks, device tracks with
 * their waveforms, and the times diary entries refer to. Everything else is in the page as HTML (`html.ts`).
 */
import { DEFAULT_FORMAT } from "../layout.ts";
import { type Envelope, getStoredPercentile } from "../audio.ts";
import { type Id, type MontagePlan } from "@feldspur/core";
import { toPlainDateString, toPlainTimeString } from "@feldspur/core/time";
import type { SessionTranscript, SessionTranscriptHeader } from "../session-transcript.ts";
import { type ViewerOptions } from "./viewer-options.ts";
import { getDeviceTracks, planShots } from "../montage-shots.ts";

/**
 * Data for the script; everything else is in the page as HTML. Times in ms video time.
 * Stored as JSON in the element `feldspur-daten` and read as `viewerData` in `packages/media/src/viewer/runtime.ts`.
 * The names are short because they recur per section and recording. If the shape changes: `VIEWER_DATA_VERSION`.
 */
export interface ViewerData {
  v: number;
  title: string;
  /** Field day, already in the page's notation (DD.MM.YYYY). */
  date: string;
  /** Full montage ID (three blocks), see `handbuch/_begriffe.qmd`. */
  montageId: string;
  mediaFile: string;
  durationMs: number;
  /** Montage in real time (`MontagePlan.montageMode === "realtime"`): the time of day keeps running between recordings too. */
  realtime: boolean;
  /**
   * Sections of the montage (`MontagePlan.segments`, `packages/core/src/montage.ts`).
   * k = e: episode, g: interval in real time, c: short card (time of day stands still). n: number of the episode, only
   * when episodes are named. m0/m1: start and end in ms video time; c0/c1: the same positions as time of day
   * (`PlainDateTimeMs` as in `packages/core/src/time.ts`).
   */
  segments: { k: "e" | "g" | "c"; n?: number; m0: number; m1: number; c0: number; c1: number }[];
  /** Start and end of the session as text (`formatSessionEdges`), for the message that a time lies outside of it. */
  sessionStartText: string;
  sessionEndText: string;
  /** Audio tracks in the video; track 0 is the mix. */
  audio: string[];
  /**
   * Device tracks of the timeline: one lane per device with audio, containing its recordings (`clips`, m0/m1 in ms).
   */
  lanes: {
    title: string;
    sourceKind: "audio" | "video";
    /** This device is the session's reference clock. */
    ref: boolean;
    /** Index of its own audio track in the video, otherwise -1. */
    audio: number;
    /** w: envelope as Base64 (one byte per value, 0 = silent), ws: distance between values in ms. */
    clips: { label: string; file: string; m0: number; m1: number; w?: string; ws?: number }[];
  }[];
  /**
   * The time each diary entry refers to (`SessionTranscriptEntry.referredRangeMontageMs`), m0/m1 in ms video time,
   * c0/c1 as time of day like in `segments` (`referredPlainDateTimeRange`); only entries that have one. The timeline
   * draws a bar for each in the row “Fotos und Tagebuch”.
   */
  diaryEntryReferredRanges: { m0: number; m1: number; c0: number; c1: number }[];
}

/** Version of the embedded data (feldspur-daten). */
const VIEWER_DATA_VERSION = 2;

/** Waveform: at most this many values per recording, not finer than WAVE_STEP_MS. */
const WAVE_MAX = 4000;
const WAVE_STEP_MS = 250;
/** Quieter than this counts as silence in the waveform (like WAVEFORM_FLOOR_DB in the app). */
const WAVE_FLOOR_DB = -60;

/**
 * Assembles the data for the script (sections, audio tracks, device tracks). Exported specifically for tests
 * (`packages/media/test/viewer.test.ts`) and via `packages/media/src/index.ts`.
 */
export function getViewerData(
  sessionTranscript: SessionTranscript,
  options: Pick<ViewerOptions, "mediaFileName" | "audioTracks" | "envelopes" | "fps">,
): ViewerData {
  const { plan, header } = sessionTranscript;
  const audioTracks = options.audioTracks ?? [{ title: "Ton" }];
  const [sessionStartText, sessionEndText] = formatSessionEdges(plan.segments, header);
  return {
    v: VIEWER_DATA_VERSION,
    title: header.title,
    date: formatSessionDay(header),
    montageId: header.montageId,
    mediaFile: options.mediaFileName,
    durationMs: Math.round(plan.durationMs),
    realtime: plan.montageMode === "realtime",
    segments: plan.segments.map((segment) => ({
      k: segment.kind === "episode" ? "e" : plan.montageMode === "realtime" ? "g" : "c",
      ...(segment.kind === "episode" && sessionTranscript.episodes ? { n: segment.episode.index } : {}),
      m0: Math.round(segment.montageStartMs),
      m1: Math.round(segment.montageStartMs + segment.montageMs),
      c0: Math.round(segment.startPlainDateTimeMs),
      c1: Math.round(segment.endPlainDateTimeMs),
    })),
    sessionStartText,
    sessionEndText,
    audio: audioTracks.map((audioTrack) => audioTrack.title),
    lanes: getLanes(sessionTranscript, audioTracks, options.envelopes, options.fps ?? DEFAULT_FORMAT.fps),
    diaryEntryReferredRanges: sessionTranscript.entries.flatMap(
      ({ referredRangeMontageMs, referredPlainDateTimeRange }) =>
        referredRangeMontageMs && referredPlainDateTimeRange
          ? [
              {
                m0: Math.round(referredRangeMontageMs.from),
                m1: Math.round(referredRangeMontageMs.to),
                c0: referredPlainDateTimeRange.startPlainDateTimeMs,
                c1: referredPlainDateTimeRange.endPlainDateTimeMs,
              },
            ]
          : [],
    ),
  };
}

/**
 * Session time (`plainDateTimeMs`) at a position of the montage; in a card the start of the interval. Inverse of
 * `MontagePlan.toMontage`. In the browser `getPlainDateTimeMsAt` in `packages/media/src/viewer/runtime.ts` computes the
 * same from the embedded sections; both must match.
 */
export function getPlainDateTimeMsAtMontage(plan: MontagePlan, montageMs: number): number {
  const segment =
    plan.segments.find(
      (planSegment) =>
        montageMs >= planSegment.montageStartMs && montageMs < planSegment.montageStartMs + planSegment.montageMs,
    ) ?? plan.segments.at(-1);
  if (!segment) return 0;
  const linear = segment.kind === "episode" || plan.montageMode === "realtime";
  return linear
    ? segment.startPlainDateTimeMs +
        Math.min(montageMs - segment.montageStartMs, segment.endPlainDateTimeMs - segment.startPlainDateTimeMs)
    : segment.startPlainDateTimeMs;
}

/** “2026-09-14” → “14.09.2026”; everything else stays as it is. */
export function formatDisplayDate(plainDateString: string): string {
  const [year, month, day] = plainDateString.split("-");
  return year && month && day ? `${day}.${month}.${year}` : plainDateString;
}

/** The session's day as the viewer names it, “14.09.2026”; empty while it is not known yet. */
export function formatSessionDay(header: Pick<SessionTranscriptHeader, "date" | "isDateAwaitingMaterial">): string {
  return header.isDateAwaitingMaterial ? "" : formatDisplayDate(header.date);
}

/** The day of a moment without its year, as it stands before a time of day: “14.09.”. */
export function formatDisplayDay(plainDateTimeMs: number): string {
  return formatDisplayDate(toPlainDateString(plainDateTimeMs)).slice(0, "14.09.".length);
}

/**
 * Start and end of a montage as time of day: “09:57” and “13:42”; both empty while nothing lies on the time axis. If it
 * runs past midnight, each with its day in front (“14.09. 22:57”), day and time not to be broken apart; if both lie in
 * the same minute, with seconds.
 *
 * @param header Says whether the session's day is known; while it is not, no day stands in front.
 */
export function formatSessionEdges(
  segments: readonly Pick<MontagePlan["segments"][number], "startPlainDateTimeMs" | "endPlainDateTimeMs">[],
  { isDateAwaitingMaterial }: Pick<SessionTranscriptHeader, "isDateAwaitingMaterial">,
): [string, string] {
  const [firstSegment, lastSegment] = [segments[0], segments.at(-1)];
  if (!firstSegment || !lastSegment) return ["", ""];
  const { startPlainDateTimeMs } = firstSegment;
  const { endPlainDateTimeMs } = lastSegment;
  const isDayNamed =
    !isDateAwaitingMaterial && toPlainDateString(startPlainDateTimeMs) !== toPlainDateString(endPlainDateTimeMs);
  const formatEdges = (smallestUnit: "minute" | "second"): [string, string] => {
    const formatEdge = (plainDateTimeMs: number) =>
      `${isDayNamed ? `${formatDisplayDay(plainDateTimeMs)}\u00a0` : ""}${toPlainTimeString(plainDateTimeMs, { smallestUnit })}`;
    return [formatEdge(startPlainDateTimeMs), formatEdge(endPlainDateTimeMs)];
  };
  const [startText, endText] = formatEdges("minute");
  return startText === endText ? formatEdges("second") : [startText, endText];
}

/** Tracks per device with their recordings in video time, in the same order as the device tracks in the video. */
function getLanes(
  sessionTranscript: SessionTranscript,
  audioTracks: { title: string; deviceId?: Id }[],
  envelopes: Map<Id, Envelope> | undefined,
  fps: number,
): ViewerData["lanes"] {
  // The same montage shots and frame numbers from which `packages/media/src/montage-video.ts` builds the video: that
  // way the bars lie exactly where the recording can be heard in the video.
  const montageShots = planShots(sessionTranscript, fps);
  const frameMs = 1000 / fps;
  const clips = new Map<
    Id,
    { label: string; file: string; startFrame: number; endFrame: number; source: Id; fromMediaMs: number }[]
  >();
  const boosts = new Map<Id, number>();
  const encodeClipWave = (clip: { source: Id; fromMediaMs: number; startFrame: number; endFrame: number }) => {
    const envelope = envelopes?.get(clip.source);
    if (!envelope) return {};
    if (!boosts.has(clip.source)) boosts.set(clip.source, getWaveBoostDb(envelope));
    return encodeWaveSection(
      envelope,
      clip.fromMediaMs,
      (clip.endFrame - clip.startFrame) * frameMs,
      boosts.get(clip.source),
    );
  };
  const sourceKindsByDeviceId = new Map<Id, Set<string>>();
  for (const montageShot of montageShots)
    for (const audio of montageShot.audios) {
      const device = audio.source.deviceId;
      if (!device) continue;
      if (!sourceKindsByDeviceId.has(device)) sourceKindsByDeviceId.set(device, new Set());
      sourceKindsByDeviceId.get(device)!.add(audio.source.sourceKind);
      const list = clips.get(device) ?? [];
      clips.set(device, list);
      // If the montage shot follows the previous one of the same source without a gap, they become one continuous bar.
      const last = list.findLast((clip) => clip.label === audio.source.label);
      if (last && last.endFrame === montageShot.startFrame) last.endFrame = montageShot.endFrame;
      else
        list.push({
          label: audio.source.label,
          file: audio.source.fileName,
          startFrame: montageShot.startFrame,
          endFrame: montageShot.endFrame,
          source: audio.source.id,
          fromMediaMs: audio.fromMediaMs,
        });
    }
  const referenceDeviceId = sessionTranscript.timelineInput.devices.find((device) => device.isReference)?.id;
  return getDeviceTracks(sessionTranscript, montageShots).map((track) => ({
    title: track.title,
    sourceKind: sourceKindsByDeviceId.get(track.deviceId)?.has("video") ? "video" : "audio",
    ref: track.deviceId === referenceDeviceId,
    // Track 0 is the mix and belongs to no device, so search from 1.
    audio: audioTracks.findIndex((audioTrack, index) => index > 0 && audioTrack.deviceId === track.deviceId),
    clips: (clips.get(track.deviceId) ?? [])
      .toSorted((a, b) => a.startFrame - b.startFrame)
      .map((clip) => ({
        label: clip.label,
        file: clip.file,
        m0: Math.round(clip.startFrame * frameMs),
        m1: Math.round(clip.endFrame * frameMs),
        ...encodeClipWave(clip),
      })),
  }));
}

/** Boost in dB so quiet recordings also get a readable waveform (loud parts at about −6 dB). */
function getWaveBoostDb(envelope: Envelope): number {
  if (!envelope.db.length) return 0;
  return Math.min(30, Math.max(0, -6 - getStoredPercentile(envelope, 0.98)));
}

/** Envelope of a section for the timeline: per value the loudest level, 0 … 255. */
function encodeWaveSection(
  envelope: Envelope,
  fromMediaMs: number,
  durationMs: number,
  boostDb = 0,
): { w: string; ws: number } {
  const stepMs = Math.max(WAVE_STEP_MS, durationMs / WAVE_MAX);
  const valueCount = Math.max(1, Math.ceil(durationMs / stepMs));
  const out = Buffer.alloc(valueCount);
  for (let valueIndex = 0; valueIndex < valueCount; valueIndex++) {
    const fromIndex = Math.max(0, Math.floor(((fromMediaMs + valueIndex * stepMs) / 1000) * envelope.rate));
    const toIndex = Math.min(
      envelope.db.length,
      Math.max(fromIndex + 1, Math.floor(((fromMediaMs + (valueIndex + 1) * stepMs) / 1000) * envelope.rate)),
    );
    let db = -Infinity;
    for (let envelopeIndex = fromIndex; envelopeIndex < toIndex; envelopeIndex++)
      if (envelope.db[envelopeIndex]! > db) db = envelope.db[envelopeIndex]!;
    out[valueIndex] = Math.round(Math.min(1, Math.max(0, 1 - (db + boostDb) / WAVE_FLOOR_DB)) * 255);
  }
  return { w: out.toString("base64"), ws: Math.round(stepMs) };
}
