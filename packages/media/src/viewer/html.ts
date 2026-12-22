/**
 * Viewer (issue #122): an HTML file next to the montage video. It shows the session transcript in sync with the video,
 * with images, context, timeline and on request the device tracks individually.
 *
 * The session transcript is in the file as finished HTML (readable and printable even without script); the script only
 * attaches behaviour. Everything is embedded (fonts, images, script), nothing is loaded later. The file must run in
 * every current browser, not only in Chromium (see AGENTS.md).
 *
 * Context: “Ausgeben” (export) step. `exportSession` (`packages/media/src/export.ts`) calls
 * `formatSessionTranscriptHtml` when montage video and viewer are chosen, and writes the result as .html next to the
 * video; the basis is the same session transcript (`SessionTranscript`, `packages/media/src/session-transcript.ts`) as
 * for the .docx. This file runs in Node (main process) and builds the page; in the browser only what `viewerScript`
 * embeds runs: `runtime.ts` (behaviour) and `mp4-audio.ts` (reading audio tracks). Look: `style.ts`, fonts: `fonts.ts`.
 * Described for researchers in `handbuch/_handbuch-ausgeben.qmd` (section “Viewer (.html)”).
 */
import { toPlainDateString, toPlainTimeString } from "@feldspur/core/time";
import type { Id, MontagePlan } from "@feldspur/core";
import { getStoredPercentile, type Envelope } from "../audio.ts";
import { DEFAULT_FORMAT } from "../layout.ts";
import { getDeviceTracks, planShots } from "../montage-video.ts";
import {
  formatTimeMark,
  type ImageRef,
  type SessionTranscript,
  type SessionTranscriptContext,
  type SessionTranscriptEntry,
  type SessionTranscriptEntryOrigin,
} from "../session-transcript.ts";
import type { Still } from "../stills.ts";
import { VIEWER_FONTS } from "./fonts.ts";
import { readMp4Audio } from "./mp4-audio.ts";
import { getShortLine, omitFullTextLabel, type ShortLine } from "./short-line.ts";
import { runViewer } from "./runtime.ts";
import { VIEWER_CSS } from "./style.ts";

/** Version of the embedded data (feldspur-daten). */
const VIEWER_DATA_VERSION = 2;

/** What `exportSession` (`packages/media/src/export.ts`) gives the viewer besides the session transcript. */
export interface ViewerOptions {
  /** File name of the montage video in the same folder. */
  mediaFileName: string;
  /**
   * Images per line (photos, diary scans) as JPEG, in the order of `entry.images`. They are embedded;
   * `null` or missing means: not embedded, the page then refers to the original file.
   */
  stills: Map<SessionTranscriptEntry, (Still | null)[]>;
  /** The same for the context items (`transcript.context`). */
  contextStills?: Map<SessionTranscriptContext, (Still | null)[]>;
  /** Audio tracks in the montage video, in their order (track 1: mix). Without this only the mix. */
  audioTracks?: { title: string; deviceId?: Id }[];
  /** Envelopes of the recordings (audio analysis), per source. From them the waveform in the device tracks. */
  envelopes?: Map<Id, Envelope>;
  /** Frames per second of the montage video (issue #250); the device tracks follow the same frame boundaries. */
  fps?: number;
  /**
   * Version for the app (room “Vorschau” (preview), issue #131): instead of the montage video the app plays the
   * originals, images it loads itself (`ViewerParts.images`), every line with an origin gets the pencil that leads to
   * where the line is made, and “Stelle kopieren” (copy position) is dropped, because citing happens only from the
   * export. What the app shows itself or does not show at all is missing or `hidden` (title of the keys dialog, menu
   * “Ansicht” (view), details above the first line, full screen button); the look comes from the app
   * (`embeddedViewer.css` there).
   */
  app?: boolean;
  /**
   * Only with `app`: sources whose position Feldspur only assumes (status “prüfen”, `PlacementStatus` "check"). Their
   * photo and start lines say so and offer the way to the clock of their device.
   */
  uncertainSourceIds?: ReadonlySet<Id>;
  /**
   * Only with `app`: the label of each diary entry as the app writes it elsewhere (“T-02 · 2”: the second entry on the
   * scan T-02), by the entry's id. The app's lines are short (`short-line.ts`); an entry without a label here keeps the
   * full wording.
   */
  diaryEntryLabelById?: ReadonlyMap<Id, string>;
}

/**
 * The parts of the page individually: for the HTML file (`formatSessionTranscriptHtml`) and for the app
 * (`getViewerParts`).
 */
export interface ViewerParts {
  /** Text for `<title>`. */
  title: string;
  /** Look, content of a `<style>`; for the HTML file with the fonts embedded, for the app without them. */
  css: string;
  /** Content of `<body>` without the script, including the data (`feldspur-daten`). */
  body: string;
  /** Only in the app: images in the order of the `data-img` numbers; the app renders them when they come into view. */
  images: ImageRef[];
  /** Only in the app: origin per line (index like `data-i`), null = nothing to edit. */
  origins: (SessionTranscriptEntryOrigin | null)[];
}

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
  /** Audio tracks in the video; track 0 is the mix. */
  audio: string[];
  /**
   * Device tracks of the timeline: one lane per device with audio, containing its recordings (`clips`, m0/m1 in ms).
   */
  lanes: {
    title: string;
    kind: "audio" | "video";
    /** This device is the session's reference clock. */
    ref: boolean;
    /** Index of its own audio track in the video, otherwise -1. */
    audio: number;
    /** w: envelope as Base64 (one byte per value, 0 = silent), ws: distance between values in ms. */
    clips: { label: string; file: string; m0: number; m1: number; w?: string; ws?: number }[];
  }[];
  /**
   * The time each diary entry refers to (`SessionTranscriptEntry.referredRangeMontageMs`), m0/m1 in ms video time,
   * c0/c1 as time of day like in `segments` (`referredPlainDateTimeRange`); only entries that have one. The timeline draws a bar for each in the row “Fotos und Tagebuch”.
   */
  diaryEntryReferredRanges: { m0: number; m1: number; c0: number; c1: number }[];
}

const ESC: Record<string, string> = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" };
const escapeHtml = (text: string) => text.replace(/[&<>"']/g, (character) => ESC[character]!);
const padTwoDigits = (value: number) => String(value).padStart(2, "0");

/** Video time like “1:02:03”. */
function formatVideoTime(montageMs: number): string {
  const totalSeconds = Math.floor(montageMs / 1000);
  return `${Math.floor(totalSeconds / 3600)}:${padTwoDigits(Math.floor(totalSeconds / 60) % 60)}:${padTwoDigits(totalSeconds % 60)}`;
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

/**
 * Icons of the line kinds as SVG paths on a 16 grid. The keys are partly `SessionTranscriptEntry.kind`
 * (photo, diary, sync, card, end). `audio` and `video` appear once more in `runtime.ts` (IC_AUDIO, IC_VIDEO),
 * because the embedded script must not take anything from here.
 */
const ICON: Record<string, string> = {
  audio: "M8 2.5a2 2 0 0 1 2 2v3.5a2 2 0 0 1-4 0V4.5a2 2 0 0 1 2-2ZM4 8a4 4 0 0 0 8 0M8 12v2.5",
  video: "M3 5.5h7.5a1 1 0 0 1 1 1v5a1 1 0 0 1-1 1H3a1 1 0 0 1-1-1v-5a1 1 0 0 1 1-1ZM11.5 8.2 15 6v6l-3.5-2.2",
  photo:
    "M2.5 5h2.2l1.2-1.5h4.2L11.3 5h2.2a1 1 0 0 1 1 1v6.5a1 1 0 0 1-1 1h-11a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1ZM8 7a2.3 2.3 0 1 0 0 4.6A2.3 2.3 0 0 0 8 7Z",
  diary: "M4 2.5h7.5a1 1 0 0 1 1 1v9a1 1 0 0 1-1 1H4ZM4 2.5v11M2.8 5h2.4M2.8 8h2.4M2.8 11h2.4M7 5.5h3.5M7 8h3.5",
  sync: "M10.5 3l3 3-3 3M13.5 6h-7a4 4 0 0 0 0 8H9",
  card: "M4 8h.01M8 8h.01M12 8h.01",
  end: "M4 3v10M4 3.3h8v5H4",
};
const formatIconSvg = (kind: string) =>
  `<svg class="svg-icon" viewBox="0 0 16 16" aria-hidden="true"><path d="${ICON[kind]}"/></svg>`;
const formatSvg = (path: string, className = "svg-icon") =>
  `<svg class="${className}" viewBox="0 0 16 16" aria-hidden="true"><path d="${path}"/></svg>`;
const CLOSE = formatSvg("m4 4 8 8M12 4l-8 8");
const SEARCH_ICON = formatSvg("M10.5 10.5 14 14M11.5 7a4.5 4.5 0 1 1-9 0 4.5 4.5 0 0 1 9 0Z");
/** The app icon for the title bar, embedded as a drawing (the page must not load an image file). */
const SYMBOL = `<svg class="symbol" viewBox="64 64 896 896" role="img" aria-label="Feldspur"><defs><linearGradient id="symbol-background" x1="0" y1="0" x2="0.6" y2="1"><stop offset="0" stop-color="#e6ab68"/><stop offset="1" stop-color="#bf5f34"/></linearGradient><linearGradient id="symbol-paper" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fdf6e9"/><stop offset="1" stop-color="#f3e5cc"/></linearGradient></defs><rect x="64" y="64" width="896" height="896" rx="200" fill="url(#symbol-background)"/><g transform="rotate(-4 512 540)"><rect x="196" y="250" width="632" height="560" rx="48" fill="#6e3218" opacity="0.28" transform="translate(8 20)"/><rect x="196" y="250" width="632" height="560" rx="48" fill="url(#symbol-paper)"/><rect x="262" y="368" width="330" height="72" rx="36" fill="#7f8f5a"/><rect x="404" y="494" width="358" height="72" rx="36" fill="#d07a3e"/><rect x="300" y="620" width="250" height="72" rx="36" fill="#a8452c"/></g><line x1="522" y1="222" x2="522" y2="840" stroke="#3a281d" stroke-width="30" stroke-linecap="round"/><path d="M522 218 L 700 270 L 522 322 Z" fill="#3a281d" stroke="#3a281d" stroke-width="22" stroke-linejoin="round"/></svg>`;

/** Content-Security-Policy: no network access, only embedded content and the video next to it. */
export const VIEWER_CSP =
  "default-src 'none'; img-src data: blob:; media-src 'self' file: blob: data:; style-src 'unsafe-inline'; " +
  "script-src 'unsafe-inline'; font-src data:; base-uri 'none'; form-action 'none'";

/** “2026-09-14” → “14.09.2026”; everything else stays as it is. */
function formatDisplayDate(plainDateString: string): string {
  const [year, month, day] = plainDateString.split("-");
  return year && month && day ? `${day}.${month}.${year}` : plainDateString;
}

/**
 * “09:57 – 13:42”: start and end of the montage as time of day. If it runs past midnight, each with its day in front
 * (“14.09. 22:57 – 15.09. 01:42”); day and time stay on one line.
 */
function formatSessionRange(segments: SessionTranscript["plan"]["segments"]): string {
  const firstSegment = segments[0];
  const lastSegment = segments.at(-1);
  if (!firstSegment || !lastSegment) return "";
  const moments = [firstSegment.startPlainDateTimeMs, lastSegment.endPlainDateTimeMs];
  const [startDay, endDay] = moments.map((moment) => toPlainDateString(moment));
  const formatMoment = (moment: number) => {
    const plainTimeString = toPlainTimeString(moment, { smallestUnit: "minute" });
    if (startDay === endDay) return plainTimeString;
    return `${formatDisplayDate(toPlainDateString(moment)).slice(0, "14.09.".length)}\u00a0${plainTimeString}`;
  };
  return moments.map(formatMoment).join(" – ");
}

/** Waveform: at most this many values per recording, not finer than WAVE_STEP_MS. */
const WAVE_MAX = 4000;
const WAVE_STEP_MS = 250;
/** Quieter than this counts as silence in the waveform (like WAVEFORM_FLOOR_DB in the app). */
const WAVE_FLOOR_DB = -60;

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
  const kinds = new Map<Id, Set<string>>();
  for (const montageShot of montageShots)
    for (const audio of montageShot.audios) {
      const device = audio.source.deviceId;
      if (!device) continue;
      if (!kinds.has(device)) kinds.set(device, new Set());
      kinds.get(device)!.add(audio.source.kind);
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
  const referenceDeviceId = sessionTranscript.input.devices.find((device) => device.isReference)?.id;
  return getDeviceTracks(sessionTranscript, montageShots).map((track) => ({
    title: track.title,
    kind: kinds.get(track.deviceId)?.has("video") ? "video" : "audio",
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
  return {
    v: VIEWER_DATA_VERSION,
    title: header.title,
    date: formatDisplayDate(header.date),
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

/** An embedded image as a button (the script enlarges it), named by `caption`; without an image the note text `missing`. */
function formatImageButtonHtml(still: Still | null, caption: string, alt: string, missing: string): string {
  if (!still) return `<span class="no-image">${escapeHtml(missing)}</span>`;
  const source = `data:image/jpeg;base64,${still.data.toString("base64")}`;
  return `<button class="image" type="button" aria-label="Bild vergrößern: ${escapeHtml(caption)}"><img src="${source}" width="${still.width}" height="${still.height}" alt="${escapeHtml(alt)}" loading="lazy" decoding="async"></button>`;
}

/**
 * All images of a line or a context item. `scanOnly`: diary page available only as a scan.
 * `lazy` (app only): instead of embedded images empty `<img data-img="n">`; the list collects what has to be loaded for
 * them.
 */
function formatImagesHtml(
  refs: SessionTranscriptEntry["images"],
  stills: (Still | null)[],
  caption: string,
  scanOnly: boolean,
  lazy?: ImageRef[],
): string {
  if (!refs.length) return "";
  const alt = scanOnly ? `${caption} (nur Scan, nicht abgetippt)` : caption;
  if (lazy)
    return `<div class="images">${refs
      .map(
        (imageRef) =>
          `<button class="image" type="button" aria-label="Bild vergrößern: ${escapeHtml(alt)}"><img data-img="${lazy.push(imageRef) - 1}" alt="${escapeHtml(imageRef.imageDescription ?? alt)}"></button>`,
      )
      .join("")}</div>`;
  return `<div class="images">${refs
    .map((imageRef, index) =>
      formatImageButtonHtml(
        stills[index] ?? null,
        alt,
        imageRef.imageDescription ?? alt,
        `[Scan ${imageRef.diaryEntryFrame ? `S. ${imageRef.diaryEntryFrame.scanPageIndex + 1} ` : ""}nicht eingebettet, siehe Originaldatei]`,
      ),
    )
    .join("")}</div>`;
}

/**
 * A line of the session transcript as `<li>`: margin column with time of day (button for jumping), icon of the line
 * kind,
 * text. The script reads `data-m` (ms video time) and the class `k-<kind>` to match the line to the video.
 * `contextLookup`: context items that can be referred to (key → element ID or name).
 * `lastSourceName`: most recently named recording across the lines, so its name only appears when it changes.
 * `lazy`, `uncertainSourceIds`, `diaryEntryLabelById`: only in the app, see `ViewerOptions`.
 */
function formatEntryHtml(
  sessionTranscript: SessionTranscript,
  entry: SessionTranscriptEntry,
  entryIndex: number,
  stills: (Still | null)[],
  contextLookup: { keyToId: Map<string, string>; names: Map<string, string> },
  lastSourceName: { name: string },
  lazy?: ImageRef[],
  uncertainSourceIds?: ReadonlySet<Id>,
  diaryEntryLabelById?: ReadonlyMap<Id, string>,
): string {
  const plainDateTimeMs = getPlainDateTimeMsAtMontage(sessionTranscript.plan, entry.montageMs);
  // Only in the app: the line in its short form, as the design writes it.
  const shortLine = lazy ? getShortLine(sessionTranscript, entry, diaryEntryLabelById ?? new Map()) : null;
  const gutter =
    entry.kind === "diary"
      ? entry.plainTimeString.slice(0, 5)
      : (entry.plainTimeString.split("–")[0] ?? "") || toPlainTimeString(plainDateTimeMs);
  const jump = entry.kind === "end" ? "Zum Ende springen" : `Zu ${gutter} springen`;
  // Three notations of the position (time of day, video time, time mark as in the .docx); which one is visible is
  // chosen
  // in the viewer under “Ansicht” (view) (CSS via `data-line-time`).
  const timeButton = `<button class="line-time-button tabular-digits" type="button" aria-label="${escapeHtml(jump)}"><span class="line-plain-time">${escapeHtml(gutter)}</span><span class="line-video-time">${formatVideoTime(entry.montageMs)}</span><span class="line-time-mark">${formatTimeMark(entry.montageMs)}</span></button>`;
  const glyph =
    entry.kind === "start"
      ? formatIconSvg(entry.head.startsWith("Video") ? "video" : "audio")
      : entry.kind === "line"
        ? '<i class="dot"></i>'
        : ICON[entry.kind]
          ? formatIconSvg(entry.kind)
          : "";
  const glyphSpan = `<span class="line-kind-icon" aria-hidden="true">${glyph}</span>`;
  let textHtml = "";
  if (entry.kind === "episode") {
    // Episode head with a small site map: one strip per section, as wide as its duration, this episode emphasized.
    const episodeNumber = Number(/\d+/.exec(entry.head)?.[0] ?? 0);
    const episodeCount = sessionTranscript.plan.segments.filter((segment) => segment.kind === "episode").length;
    const position = sessionTranscript.plan.segments
      .map((segment) => {
        const className = segment.kind === "episode" ? (segment.episode.index === episodeNumber ? "on" : "") : "gap";
        return `<i class="${className}" style="flex:${Math.max(1, Math.round((segment.endPlainDateTimeMs - segment.startPlainDateTimeMs) / 1000))} 1 0"></i>`;
      })
      .join("");
    const episodeRange = shortLine
      ? `<span class="body tabular-digits" title="${escapeHtml(shortLine.details)}">${escapeHtml(shortLine.title)}</span>${formatShortLineDetailsHtml(shortLine)}`
      : `<span class="body tabular-digits">${escapeHtml(entry.body)}</span>`;
    textHtml = `<h2>${escapeHtml(entry.head)}</h2>${episodeRange}<span class="where" title="Episode ${episodeNumber} von ${episodeCount}">${position}</span>`;
  } else {
    let body = shortLine ? shortLine.body : entry.body;
    if (shortLine) textHtml += formatShortLineHeadHtml(shortLine, entry.kind);
    else if (entry.kind === "line") {
      if (entry.head && entry.head !== lastSourceName.name)
        textHtml += `<span class="source" title="Mitschrift aus ${escapeHtml(entry.head)}">${escapeHtml(entry.head)}</span> `;
      if (entry.head) lastSourceName.name = entry.head;
    } else
      textHtml += `<span class="line-title">${escapeHtml(entry.head)}${entry.kind === "diary" || entry.kind === "card" ? "" : ": "}</span>`;
    if (entry.kind === "line" && entry.speaker && body.startsWith(`${entry.speaker}: `)) {
      textHtml += `<span class="speaker">${escapeHtml(entry.speaker)}: </span>`;
      body = body.slice(entry.speaker.length + 2);
    }
    // Only in the app: Feldspur only assumes where this file lies. The button reports, the room leads to the clock.
    if (
      lazy &&
      (entry.kind === "photo" || entry.kind === "start") &&
      entry.origin?.kind === "source" &&
      uncertainSourceIds?.has(entry.origin.id)
    )
      textHtml += `<span class="uncertain-mark">Lage unsicher</span> <button class="link-button" type="button" data-action="sync-device-clock">Uhr abgleichen</button> `;
    if (entry.kind === "diary") {
      const rest = entry.plainTimeString.replace(/^\S+ \(/, "").replace(/\)$/, "");
      if (!shortLine && rest !== entry.plainTimeString)
        textHtml += `<span class="inline-plain-time tabular-digits"> · ${escapeHtml(rest)}</span>`;
      textHtml += "<br>";
    }
    // A short photo line: what follows its title (photo stack, description) starts on a line of its own.
    if (shortLine && entry.kind === "photo" && body) textHtml += "<br>";
    if (!shortLine && entry.kind === "card" && entry.plainTimeString)
      textHtml += `<span class="inline-plain-time tabular-digits"> · ${escapeHtml(entry.plainTimeString)} · </span>`;
    // The reference to context items is in the text at the end of the entry's own text (that is how the .docx needs
    // it; margin notes may follow on lines of their own). Here it is cut out and replaced by buttons that open the
    // context window at that place: right after the entry's own text, before its margin notes. The text after the
    // buttons is a second `.body`, so that the search finds margin notes too (`runtime.ts` searches every `.body`).
    const refs = (entry.contextRefs ?? []).filter((contextRef) => contextLookup.keyToId.has(contextRef));
    const refText = ` → Kontext: ${refs.map((contextRef) => contextLookup.names.get(contextRef)).join("; ")}`;
    const refTextIndex = refs.length ? body.lastIndexOf(refText) : -1;
    const ownText = refTextIndex >= 0 ? body.slice(0, refTextIndex) : body;
    const textAfterRefs = refTextIndex >= 0 ? body.slice(refTextIndex + refText.length) : "";
    // A short line whose text is all in its title has no text of its own.
    if (ownText || !shortLine) textHtml += `<span class="body">${escapeHtml(ownText)}</span>`;
    if (refTextIndex >= 0)
      textHtml += `<span class="context-refs"> ${refs
        .map(
          (contextRef) =>
            `<button class="context-ref" type="button" data-ctx="${contextLookup.keyToId.get(contextRef)}" aria-label="Kontext zeigen: ${escapeHtml(contextLookup.names.get(contextRef)!)}"><span class="context-mark" aria-hidden="true">→ K ${contextLookup.keyToId.get(contextRef)!.replace(/^ctx-/, "")}</span>${escapeHtml(contextLookup.names.get(contextRef)!)}</button>`,
        )
        .join(" ")}</span>`;
    if (textAfterRefs) textHtml += `<span class="body">${escapeHtml(textAfterRefs)}</span>`;
    textHtml += formatImagesHtml(
      entry.images,
      stills,
      `${entry.head} · Uhrzeit ${entry.kind === "diary" ? entry.plainTimeString.slice(0, 5) : entry.plainTimeString}`,
      /: nur Scan$|^nur Scan/.test(entry.body),
      lazy,
    );
  }
  // Only in the app: the pencil, the way to where this line is made. Its tooltip says where it leads.
  const editHint = lazy && entry.origin ? getEditHint(entry.origin) : "";
  const edit = editHint
    ? `<button class="edit" type="button" title="${escapeHtml(editHint)} (Taste E)" aria-label="${escapeHtml(editHint)}">${formatSvg("M3 13l.6-2.9 7-7a1.4 1.4 0 0 1 2 0l.3.3a1.4 1.4 0 0 1 0 2l-7 7ZM9.6 4.1l2.3 2.3")}</button>`
    : "";
  return `<li class="transcript-line kind-${entry.kind}" data-i="${entryIndex}" data-m="${Math.round(entry.montageMs)}">${timeButton}${glyphSpan}<div class="line-content">${textHtml}</div>${edit}</li>`;
}

/**
 * What a short line leaves out, for those who do not see its tooltip: the same words, read out after the short form.
 */
const formatShortLineDetailsHtml = (shortLine: ShortLine) =>
  shortLine.details ? `<span class="visually-hidden"> (${escapeHtml(shortLine.details)}) </span>` : "";

/**
 * The front of a short line (only in the app): the short label in the colour of its kind, then the few words of the
 * title. What the short form leaves out is the tooltip, and stands hidden behind it for screen readers. A transcript
 * line carries only the label (nothing of it is left out, the tooltip names recording, device and file); at a diary
 * entry the times stand small behind the label, as the design shows them.
 */
function formatShortLineHeadHtml(shortLine: ShortLine, kind: SessionTranscriptEntry["kind"]): string {
  const titleAttribute = shortLine.details ? ` title="${escapeHtml(shortLine.details)}"` : "";
  const label = shortLine.shortLabel
    ? `<span class="source source-${shortLine.shortLabel.kind}">${escapeHtml(shortLine.shortLabel.text)}</span>`
    : "";
  if (kind === "line")
    return `<span class="source source-${shortLine.shortLabel?.kind ?? ""}"${titleAttribute}>${escapeHtml(shortLine.shortLabel?.text ?? "")}</span> `;
  if (kind === "diary")
    return `<span class="line-title"${titleAttribute}>${label}</span> <span class="inline-plain-time tabular-digits">${escapeHtml(shortLine.title)}</span>${formatShortLineDetailsHtml(shortLine)}`;
  return `<span class="line-title"${titleAttribute}>${label}${label ? " " : ""}${escapeHtml(shortLine.title)}</span>${formatShortLineDetailsHtml(shortLine)} `;
}

/**
 * Name and tooltip of the pencil per origin of the line: it names the room the line is made in. The room “Vorschau”
 * (preview) of the app builds the matching address from the same origin.
 */
function getEditHint(origin: SessionTranscriptEntryOrigin): string {
  if (origin.kind === "source")
    return origin.isPhoto ? "Dieses Foto in der Transkription öffnen" : "Diese Aufnahme auf der Zeitachse zeigen";
  return EDIT_HINT[origin.kind];
}
const EDIT_HINT: Record<Exclude<SessionTranscriptEntryOrigin["kind"], "source">, string> = {
  line: "Diese Zeile in der Transkription bearbeiten",
  diary: "Diesen Eintrag in der Transkription bearbeiten",
  sync: "Den Anker dieser Aufnahme auf der Zeitachse zeigen",
  episode: "Diese Episode auf der Zeitachse zeigen",
};

/** Details of the context item; the times after “erwähnt um” (mentioned at) jump to the mentioning line. */
function formatContextDetailsHtml(details: string, mentions: number[]): string {
  const text = details.replace(/^[\s·,]+/, "");
  const match = /^(.*erwähnt um )(.+)$/s.exec(text);
  const times = match?.[2]!.split(", ") ?? [];
  if (!match || times.length !== mentions.length) return escapeHtml(text);
  return `${escapeHtml(match[1]!)}${times
    .map(
      (plainTimeString, index) =>
        `<button class="tabular-digits" type="button" data-m="${Math.round(mentions[index]!)}" title="Zur Stelle im Einsatztranskript">${escapeHtml(plainTimeString)}</button>`,
    )
    .join(", ")}`;
}

/** A context item for the “Kontext” (context) window: its text, and `mentions`, the video times (ms) of the references. */
function formatContextHtml(
  contextItem: SessionTranscriptContext,
  body: string,
  id: string,
  stills: (Still | null)[],
  mentions: number[],
  lazy?: ImageRef[],
): string {
  const name = contextItem.head.replace(/^Kontext · /, "");
  // “K 2”: the number is the item's place in the order, as in the element ID (`ctx-2`).
  const contextNumber = `K ${id.replace(/^ctx-/, "")}`;
  return `<li class="context-item" id="${id}"><h3><span class="context-number">${contextNumber}</span> ${escapeHtml(name)}</h3>${contextItem.details ? `<p class="context-details">${formatContextDetailsHtml(contextItem.details, mentions)}</p>` : ""}${formatImagesHtml(contextItem.images, stills, `Kontext · ${name}`, false, lazy)}${body ? `<p class="body">${escapeHtml(body)}</p>` : ""}</li>`;
}

/** `@font-face` rules with the fonts from `packages/media/src/viewer/fonts.ts` as `data:` addresses. */
function formatFontCSS(): string {
  return VIEWER_FONTS.map(
    (font) =>
      `@font-face{font-family:"${font.family}";font-weight:${font.weight};font-style:${font.style};font-display:swap;src:url(data:font/woff2;base64,${font.woff2}) format("woff2")}`,
  ).join("\n");
}

/**
 * The script: helper functions as source text, without references to the outside (see runtime.ts).
 * `runViewer` gets `readMp4Audio` as an argument, because there is no shared module in the browser.
 */
export function getViewerScript(): string {
  const script = `"use strict";\n(${runViewer.toString()})(${readMp4Audio.toString()});`;
  // A “</script” in the source text would end the script element.
  return script.replace(/<\/(script)/gi, "<\\/$1");
}

/**
 * The whole page: head with CSS and fonts, video, control bar and timeline on the left, the
 * session transcript on the right, plus context window and dialogs, data and script at the end. The IDs in the skeleton
 * are the
 * interface to `packages/media/src/viewer/runtime.ts` (`getElement("…")` there) and `style.ts`.
 */
export function formatSessionTranscriptHtml(sessionTranscript: SessionTranscript, options: ViewerOptions): string {
  const parts = getViewerParts(sessionTranscript, options);
  return `<!doctype html>
<html lang="de">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="${VIEWER_CSP}">
<meta name="generator" content="Feldspur">
<meta name="feldspur-montage-id" content="${escapeHtml(sessionTranscript.header.montageId)}">
<title>${escapeHtml(parts.title)}</title>
<style>
${parts.css}
</style>
</head>
<body>
${parts.body}
<script>
${getViewerScript()}
</script>
</body>
</html>
`;
}

/**
 * The page in parts. The HTML file joins them with the script; the app (`options.app`) loads them into its room
 * “Vorschau” (preview) and calls `runViewer` itself.
 */
export function getViewerParts(sessionTranscript: SessionTranscript, options: ViewerOptions): ViewerParts {
  const header = sessionTranscript.header;
  const lazy: ImageRef[] | undefined = options.app ? [] : undefined;
  const data = getViewerData(sessionTranscript, options);
  const date = formatDisplayDate(header.date);
  const keyToId = new Map(sessionTranscript.context.map((contextItem, index) => [contextItem.key, `ctx-${index + 1}`]));
  const names = new Map(
    sessionTranscript.context.map((contextItem) => [contextItem.key, contextItem.head.replace(/^Kontext · /, "")]),
  );
  const lastSourceName = { name: "" };
  const lines = sessionTranscript.entries
    .map((entry, index) =>
      formatEntryHtml(
        sessionTranscript,
        entry,
        index,
        options.stills.get(entry) ?? [],
        { keyToId, names },
        lastSourceName,
        lazy,
        options.uncertainSourceIds,
        options.diaryEntryLabelById,
      ),
    )
    .join("\n");
  const contextItems = sessionTranscript.context
    .map((contextItem) =>
      formatContextHtml(
        contextItem,
        options.app ? omitFullTextLabel(contextItem.body) : contextItem.body,
        keyToId.get(contextItem.key)!,
        options.contextStills?.get(contextItem) ?? [],
        sessionTranscript.entries
          .filter((entry) => entry.contextRefs?.includes(contextItem.key))
          .map((entry) => entry.montageMs),
        lazy,
      ),
    )
    .join("\n");
  const extra = Object.entries(header.extra).filter(([label, value]) => label.trim() && value.trim());
  const facts: [string, string][] = [
    ...(header.researchers.length ? [["Forschende", header.researchers.join(", ")] as [string, string]] : []),
    ...(header.reference ? [["Referenzuhr", header.reference] as [string, string]] : []),
    ...(options.app ? [] : [["Mediendatei", options.mediaFileName] as [string, string]]),
    [
      "Montage",
      `${header.montageId} · ${header.montageModeLabel}${options.app ? " · im Bild stehen die ersten beiden Blöcke" : ""}`,
    ],
    ...(header.sources.length ? [["Quellen", header.sources.join(", ")] as [string, string]] : []),
    ...extra,
    ...(header.dataset ?? []),
  ];
  const meta = [
    `Feldtag: ${date}${header.place ? `, ${header.place}` : ""}`,
    ...facts.map(([label, value]) => `${label}: ${value}`),
    header.contextCount
      ? `Kontext: ${header.contextCount} ${header.contextCount === 1 ? "Stück" : "Stücke"} ohne Zeitmarke, im Fenster „Kontext“.`
      : "",
    "Am Rand steht die Uhrzeit. Ein Klick auf eine Zeile springt zur Stelle im Video.",
    options.app
      ? "Das ist eine Vorschau aus den Originalen. Zitiert wird aus der Ausgabe: Erst sie hält diesen Stand fest."
      : "",
  ].filter(Boolean);
  // Escape “<”: a “</script” in title or file names would otherwise end the data element prematurely.
  const json = JSON.stringify(data).replace(/</g, "\\u003c");
  const title = `${header.title} · ${date} – Einsatztranskript mit Video`;
  const contextCount = sessionTranscript.context.length;
  const app = options.app ?? false;
  const sessionRange = formatSessionRange(sessionTranscript.plan.segments);
  const hasDiaryEntryReferredRanges = data.diaryEntryReferredRanges.length > 0;
  const mixState = `<span id="mix-state"></span><span class="grow"></span><button class="button small" id="mix-reset" type="button" hidden>Alle hören</button>`;

  const body = `<div class="app" id="app" data-context="closed" data-video="ok" data-track-control="${options.app ? "free" : "mix"}">

  <section class="stage" id="stage" data-tracks="closed" aria-label="Montagevideo">
    <div class="video-stage" id="video-stage">
    <header class="title">
      ${SYMBOL}
      <h1>${escapeHtml(header.title)}</h1>
      <span class="subtitle">${escapeHtml([date, header.place].filter(Boolean).join(" · "))}</span>
      <span class="grow"></span>
      <span class="wordmark" aria-hidden="true">Feldspur</span>
    </header>

    <div class="video" id="video" data-playing="false">
      ${options.app ? '<div id="video-element"></div>' : `<video id="video-element" src="${escapeHtml(encodeURIComponent(options.mediaFileName))}" preload="metadata" playsinline></video>`}
      <div class="video-play" aria-hidden="true"><svg viewBox="0 0 16 16"><path d="M4.5 2.5v11l9-5.5z"/></svg></div>
      <div class="video-missing">
        <b>Das Montagevideo liegt nicht neben dieser Datei.</b>
        <p>Erwartet wird <code>${escapeHtml(options.mediaFileName)}</code> im selben Ordner. Das Einsatztranskript rechts lässt sich auch ohne Video lesen.</p>
        <button class="button line" type="button" id="pick-video">Videodatei wählen…</button>
      </div>
    </div>

    <div class="transport">
      <button class="play" id="play" type="button" data-viewer-action="togglePlayback" aria-label="Abspielen" title="Abspielen (Leertaste)"><svg viewBox="0 0 16 16" id="play-icon"><path d="M4.5 2.5v11l9-5.5z"/></svg></button>
      <button class="button icon" id="previous-line" type="button" data-viewer-action="showPreviousLine" aria-label="Zur vorigen Zeile" title="Zur vorigen Zeile (Pfeil nach oben)">${formatSvg("M7.5 4 3.5 8l4 4M12.5 4l-4 4 4 4")}</button>
      <button class="button icon" id="next-line" type="button" data-viewer-action="showNextLine" aria-label="Zur nächsten Zeile" title="Zur nächsten Zeile (Pfeil nach unten)">${formatSvg("m8.5 4 4 4-4 4M3.5 4l4 4-4 4")}</button>
      <div class="current-position"><input class="tabular-digits" id="current-plain-time" type="text" inputmode="numeric" size="8" maxlength="8" autocomplete="off" spellcheck="false" data-viewer-action="focusPlainTime" aria-label="Uhrzeit" title="Uhrzeit tippen, etwa 1305, dann Enter"><span class="visually-hidden" id="current-plain-time-error"></span><small>Uhrzeit</small><span class="tabular-digits" id="current-video-position"><span class="wide-only">Video </span><span id="current-video-time"></span><span class="wide-only" id="video-duration"></span></span></div>
      <button class="button icon" id="copy" type="button"${options.app ? " hidden" : ""} aria-label="Stelle kopieren" title="Stelle kopieren (Uhrzeit, Zeitmarke, Montage-ID)">${formatSvg("M5.5 5.5V3.8a1.3 1.3 0 0 1 1.3-1.3h5.4a1.3 1.3 0 0 1 1.3 1.3v5.4a1.3 1.3 0 0 1-1.3 1.3h-1.7M3.8 5.5h5.4a1.3 1.3 0 0 1 1.3 1.3v5.4a1.3 1.3 0 0 1-1.3 1.3H3.8a1.3 1.3 0 0 1-1.3-1.3V6.8a1.3 1.3 0 0 1 1.3-1.3Z")}</button>
      <button class="button only-narrow" id="tracks-button" type="button" aria-expanded="false">${formatSvg(ICON.audio!)}Tonspuren</button>
      <button class="button tabular-digits" id="rate" type="button" title="Tempo (F7 langsamer, Umschalt+F7 schneller)">Tempo <span id="rate-value">1,0×</span></button>
      <span class="volume">
        <button class="button icon" id="mute" type="button" data-viewer-action="toggleMute" aria-label="Ton aus" aria-pressed="false" title="Ton aus (M)">${formatSvg("M2.5 6.2h2.3L8.2 3.5v9L4.8 9.8H2.5ZM10.6 5.8a3.2 3.2 0 0 1 0 4.4M12.4 4a5.8 5.8 0 0 1 0 8")}</button>
        <input type="range" id="volume" min="0" max="100" value="100" aria-label="Lautstärke" title="Lautstärke">
      </span>
      <button class="button icon" id="fullscreen" type="button"${app ? " hidden" : ""} aria-label="Vollbild" title="Vollbild (F, Doppelklick ins Video)">${formatSvg("M2.5 6V2.5H6M10 2.5h3.5V6M13.5 10v3.5H10M6 13.5H2.5V10", "svg-icon fullscreen-on-icon")}${formatSvg("M6 2.5V6H2.5M13.5 6H10V2.5M10 13.5V10h3.5M2.5 10H6v3.5", "svg-icon fullscreen-off-icon")}</button>
      ${app ? '<button class="button line" id="all-keys-button" type="button">Alle Tasten <kbd>F1</kbd></button>' : ""}
    </div>
    </div>

    <div class="controls">
    <p class="warn-bar" id="warn" role="status" hidden>${formatSvg("M8 2.5 14 13H2ZM8 6.5v3M8 11.3h.01")}<span id="warn-text"></span></p>
    <div class="timeline" id="timeline" data-zoom="1">
      <div class="grid" id="grid" aria-hidden="true"></div>
      <div class="timeline-row ruler"><div class="timeline-label"><div class="zoom" role="group" aria-label="Ausschnitt der Zeitleiste"><button class="button small line" id="zoom-out" type="button" data-viewer-action="zoomOut" ${app ? 'aria-label="Zeitachse verkleinern" title="Zeitachse verkleinern"' : 'aria-label="Zeitleiste verkleinern" title="Verkleinern (−, Mausrad über der Zeitleiste; Umschalt+Mausrad verschiebt)"'}>${formatSvg("M3.5 8h9")}</button><button class="button small line" id="zoom-in" type="button" data-viewer-action="zoomIn" ${app ? 'aria-label="Zeitachse vergrößern" title="Zeitachse vergrößern"' : 'aria-label="Zeitleiste vergrößern" title="Vergrößern (+, Mausrad über der Zeitleiste; Umschalt+Mausrad verschiebt)"'}>${formatSvg("M3.5 8h9M8 3.5v9")}</button><button class="button small" id="zoom-all" type="button" title="Ganzen Einsatz zeigen">Alles<span class="zoom-level tabular-digits" id="zoom-level"></span></button><span class="session-range tabular-digits" id="session-range" title="Anfang und Ende des Einsatzes">${sessionRange}</span></div></div><div class="timeline-track" id="ruler" title="Ziehen verschiebt den Ausschnitt"></div></div>
      <div class="timeline-row episodes"><div class="timeline-label">${sessionTranscript.episodes ? '<span class="kind-badge episode-badge" aria-hidden="true">E</span>' : ""}<span class="caption">${sessionTranscript.episodes ? "Episoden" : "Montage"}</span></div><div class="timeline-track"><div class="zoom-clip"><div class="zoom-inner" id="episodes"></div></div><input type="range" id="seek" min="0" step="1" aria-label="Stelle im Video"><div class="focusring"></div></div></div>
      <div class="timeline-row lanes-header" id="lanes-header"${app ? " hidden" : ""}><div class="timeline-label"><span class="caption">Tonspuren</span></div><div class="timeline-label">${app ? "" : mixState}<button class="button small line track-control-button" id="track-control-button" type="button" aria-haspopup="dialog" hidden><svg class="svg-icon mix-icon" viewBox="0 0 16 16" aria-hidden="true"><path d="M4 2.5v11M8 2.5v11M12 2.5v11M2.6 5.5h2.8M6.6 10h2.8M10.6 7h2.8"/></svg><svg class="svg-icon ok" viewBox="0 0 16 16" aria-hidden="true"><path d="m3.5 8.5 3 3 6-7"/></svg><span id="track-control-button-label">Erweiterte Tonspurkontrolle</span></button></div></div>
      <div id="lanes" style="display:contents"></div>
      <div class="timeline-row marks"><div class="timeline-label"><span class="caption">Fotos und Tagebuch</span></div><div class="timeline-track"><div class="zoom-inner" id="marks"></div></div></div>
      <div class="track-control-remembered" role="status"><span><b>Einzelspuren:</b> Der Browser kennt das Video von letztem Mal und fragt nur kurz nach.</span><button class="button small line" id="track-control-allow-again" type="button">Erneut freigeben</button></div>
      <div class="playhead" id="playhead"><i></i><svg viewBox="0 0 14 11" aria-hidden="true"><path d="M1 0.6 13 4.4 1 8.4Z" fill="currentColor" stroke="currentColor" stroke-width="1.2" stroke-linejoin="round"/></svg></div>
      <div class="tooltip tabular-digits" id="tooltip"></div>
    </div>
    <div class="timeline-legend"><span><i class="legend-photo"></i>Foto</span><span><i class="legend-diary"></i>Tagebuch</span><span id="hit-legend" hidden><i class="legend-hit"></i>Treffer</span><span><i class="legend-gap"></i>Zwischenzeit</span>${hasDiaryEntryReferredRanges ? '<span><i class="legend-diary-entry-referred-range"></i>Zeit, auf die sich ein Tagebucheintrag bezieht</span>' : ""}${app ? `<span class="legend-mix">${mixState}</span>` : ""}</div>
    <dl class="facts" id="facts">${facts.map(([label, value]) => `<dt>${escapeHtml(label)}</dt><dd${label === "Montage" ? ' class="tabular-digits"' : ""}>${escapeHtml(value)}</dd>`).join("")}</dl>
    </div>
  </section>

  <main class="sheet" id="sheet" data-follows="true" aria-label="Einsatztranskript">
    <div class="bar">
      ${app ? `<h2 class="sheet-heading">Einsatztranskript</h2><span class="grow"></span><button class="button icon" id="search-button" type="button" data-viewer-action="focusSearch" aria-expanded="false" aria-controls="search" aria-label="Im Einsatztranskript suchen" title="Im Einsatztranskript suchen">${SEARCH_ICON}</button>` : ""}
      <label class="search" id="search"${app ? " hidden" : ""}>${SEARCH_ICON}
        <input type="search" id="search-query" placeholder="Im Text suchen" aria-label="Im Einsatztranskript suchen" autocomplete="off" spellcheck="false">
        <span class="count tabular-digits" id="search-count" aria-live="polite"></span>
      </label>
      <button class="button icon" id="search-previous" type="button" aria-label="Voriger Treffer" hidden>${formatSvg("m4 10 4-4 4 4")}</button>
      <button class="button icon" id="search-next" type="button" aria-label="Nächster Treffer" hidden>${formatSvg("m4 6 4 4 4-4")}</button>
      ${app ? "" : '<span class="grow"></span>'}
      <button class="button switch" id="follow" type="button" role="switch" aria-checked="true" data-viewer-action="toggleFollowing" title="${app ? "Das Einsatztranskript läuft beim Abspielen mit" : "Text läuft mit (T)"}"><span class="knob" aria-hidden="true"></span><span>${app ? "" : '<span class="wide-only">Text </span>'}läuft mit</span></button>
      <details class="menu" id="view-menu"${app ? " hidden" : ""}>
        <summary class="button" aria-label="Ansicht">${formatSvg("M2.5 13 6 3.5 9.5 13M3.8 9.8h4.4M11 13l1.8-5 1.7 5M11.6 11.4h2.3")}<span class="label">Ansicht</span><span class="badge tabular-digits" id="hidden-count" hidden></span></summary>
        <div class="popover">
          <fieldset><legend>Zeilen zeigen</legend><div class="kinds" id="chips"></div></fieldset>
          <fieldset><legend>Schriftgröße</legend><div class="segmented" id="font-size"><button type="button" data-value="0.9">klein</button><button type="button" data-value="1" aria-pressed="true">normal</button><button type="button" data-value="1.15">groß</button></div></fieldset>
          <fieldset><legend>Zeit am Rand</legend><div class="segmented" id="line-time-format"><button type="button" data-value="plain-time" aria-pressed="true">Uhrzeit</button><button type="button" data-value="video">Videozeit</button><button type="button" data-value="mark">#Marke#</button></div></fieldset>
          <fieldset><legend>Hell oder dunkel</legend><div class="segmented" id="theme"><button type="button" data-value="" aria-pressed="true">System</button><button type="button" data-value="light">hell</button><button type="button" data-value="dark">dunkel</button></div></fieldset>
        </div>
      </details>
      ${contextCount ? `<button class="button line" id="context-button" type="button" aria-expanded="false" aria-controls="context" data-viewer-action="toggleContext" title="${app ? "Kontextstücke daneben ein- oder ausblenden" : "Kontext (C)"}"><span class="context-mark" aria-hidden="true">K</span>Kontext <span class="tabular-digits">${contextCount}</span></button>` : ""}
      <button class="button icon" id="keyboard-shortcuts-button" type="button"${app ? " hidden" : ""} aria-label="Tastenkürzel" title="Tastenkürzel (?)"><svg class="svg-icon" viewBox="0 0 16 16" aria-hidden="true"><rect x="1.5" y="4" width="13" height="8.5" rx="1.5"/><path d="M4 6.8h.01M6.7 6.8h.01M9.3 6.8h.01M12 6.8h.01M5 9.8h6"/></svg></button>
    </div>
    <div class="scroll" id="scroll" tabindex="-1">
      <p class="filtered" id="filtered" hidden><span id="filtered-text"></span> <button class="context-ref" type="button" id="show-all">alle zeigen</button></p>
      <div class="meta" id="meta"${app ? " hidden" : ""}>${meta.map((metaLine) => `<div>${escapeHtml(metaLine)}</div>`).join("")}</div>
      <ol class="transcript" id="transcript" data-line-time="plain-time">
${lines}
      </ol>
      <p class="empty" id="empty">Keine Zeile passt zu dieser Auswahl.</p>
    </div>
    <div class="toast" id="toast" role="status"></div>
    <button class="back" id="back" type="button"><svg viewBox="0 0 16 16" aria-hidden="true"><path d="M8 3v10M3.5 8.5 8 13l4.5-4.5"/></svg>Zur aktuellen Stelle <span class="tabular-digits" id="back-text"></span></button>
  </main>

  <aside class="context" id="context" aria-label="Kontext">
    <div class="context-header"><span class="context-mark" aria-hidden="true">K</span><h2>Kontext</h2>${app ? '<span class="context-note">ohne Uhrzeit</span>' : ""}<span class="grow"></span><button class="button icon" id="context-close" type="button" ${app ? 'aria-label="Kontext ausblenden" title="Kontext ausblenden"' : 'aria-label="Kontext schließen"'}>${CLOSE}</button></div>
    ${app ? "" : '<p class="context-subtitle">Diese Stücke gehören nicht in die Chronologie und haben keine Stelle im Video.</p>'}
    <ol class="context-list" id="context-list">
${contextItems}
    </ol>
    ${app ? '<p class="context-hint">Ein Verweis im Einsatztranskript springt hierher.</p>' : ""}
  </aside>
</div>

<dialog id="lightbox" aria-labelledby="lightbox-heading">
  <div class="dialog-header"><h2 id="lightbox-heading"></h2><button class="button icon" type="button" data-close aria-label="Schließen">${CLOSE}</button></div>
  <figure class="dialog-body" style="margin:0"><div class="big" id="lightbox-image"></div><figcaption id="lightbox-caption"></figcaption></figure>
</dialog>

<dialog id="track-control" class="wizard" data-at="1" aria-labelledby="track-control-heading">
  <div class="wizard-header">
    <div class="row"><h2 id="track-control-heading">Erweiterte Tonspurkontrolle</h2><button class="button icon" type="button" data-close aria-label="Schließen">${CLOSE}</button></div>
    <ol class="steps" id="track-control-steps"><li>Worum es geht</li><li>Video freigeben</li><li>Einzelspuren hören</li></ol>
  </div>

  <div class="wizard-body" data-step="1">
    <p class="lead">Zu hören ist die Mischung aller Geräte. Im Montagevideo liegt dahinter für jedes Gerät eine eigene Tonspur.</p>
    <ul class="gains">
      <li style="--kind-color:var(--kind-audio)"><span class="gain-icon">${formatSvg(ICON.audio!)}</span><p><b>Jedes Gerät einzeln hören</b><span>Etwa das Handy, wenn eine Stelle im Rekorder untergeht.</span></p></li>
      <li><span class="gain-icon tabular-digits">S·M</span><p><b>Stumm und solo schalten</b><span>An jeder Gerätespur der Zeitleiste: S nur diese Spur, M stumm.</span></p></li>
      <li style="--kind-color:var(--kind-video)"><span class="gain-icon">${formatSvg("M2 12.5h12M3.5 10V6.5M6.5 10V4M9.5 10V7.5M12.5 10V5")}</span><p><b>Sehen, welches Gerät gerade zu hören ist</b><span>Stumme Spuren sind in der Zeitleiste grau und durchgestrichen.</span></p></li>
    </ul>
    <div class="why">
      <p><b>Warum ein Extra-Schritt?</b> Chrome und Firefox spielen aus einer Videodatei von sich aus nur die erste Tonspur, die Mischung. Für die übrigen muss der Browser die Datei selbst lesen dürfen, und das erlaubt er nur nach einer ausdrücklichen Freigabe.</p>
      <p class="privacy"><svg class="svg-icon" viewBox="0 0 16 16" aria-hidden="true"><path d="M4 7.5h8a1 1 0 0 1 1 1v4a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1v-4a1 1 0 0 1 1-1ZM5.5 7.5V5.2a2.5 2.5 0 0 1 5 0v2.3"/></svg><span><b>Nichts verlässt diesen Rechner.</b> Diese Seite hat keinen Netzzugang. Das Video wird nur hier im Browser gelesen, nicht kopiert und nicht hochgeladen.</span></p>
    </div>
    <p class="wizard-error" id="track-control-unsupported" hidden>${formatSvg("M8 2.5 14 13H2ZM8 6.5v3M8 11.3h.01")}<span>Dieser Browser kann Tonspuren nicht einzeln abspielen. Es bleibt bei der Mischung. Aktuelle Fassungen von Chrome, Edge, Firefox und Safari können es.</span></p>
  </div>
  <div class="wizard-footer" data-step="1"><button class="button" type="button" data-close>Nicht jetzt</button><span class="grow"></span><button class="button fill" type="button" id="track-control-next">Weiter</button></div>

  <div class="wizard-body" data-step="2">
    <p class="lead">Das Montagevideo liegt im selben Ordner wie diese Datei.</p>
    <div class="drop" id="track-control-drop-zone">
      <svg class="file" viewBox="150 50 710 930" aria-hidden="true"><path d="M232 64H640L840 264V900a60 60 0 0 1-60 60H232a60 60 0 0 1-60-60V124a60 60 0 0 1 60-60Z" fill="#fdf6e9" stroke="#c9a77d" stroke-width="14"/><path d="M172 808h668v92a60 60 0 0 1-60 60H232a60 60 0 0 1-60-60Z" fill="#3a281d"/><path d="M172 808h200v152H232a60 60 0 0 1-60-60Z" fill="#a4441f"/><path d="M640 64V214a50 50 0 0 0 50 50H840Z" fill="#e3c9a8" stroke="#c9a77d" stroke-width="14" stroke-linejoin="round"/><path d="M420 400v250l210-125Z" fill="#3a281d" stroke="#3a281d" stroke-width="30" stroke-linejoin="round"/></svg>
      <code>${escapeHtml(options.mediaFileName)}</code>
      <span>hierher ziehen</span>
      <span class="or-divider">oder</span>
      <button class="button fill" type="button" id="track-control-pick-file">Video freigeben…</button>
    </div>
    <div class="wizard-error" id="track-control-error" role="alert" hidden>
      ${formatSvg("M8 2.5 14 13H2ZM8 6.5v3M8 11.3h.01")}
      <div><b id="track-control-error-heading">Das ist ein anderes Video.</b> Es bleibt bei der Mischung.
        <dl><dt>Gewählt</dt><dd class="tabular-digits" id="track-control-chosen-file"></dd><dt>Erwartet</dt><dd class="tabular-digits" id="track-control-expected-file"></dd></dl>
      </div>
    </div>
    <p class="hint" id="track-control-wait" hidden>Das Video wird gelesen…</p>
    <p class="hint">Chrome und Edge merken sich die Freigabe und fragen beim nächsten Öffnen nur kurz nach. In Safari ist dieser Schritt nicht nötig.</p>
  </div>
  <div class="wizard-footer" data-step="2"><button class="button" type="button" id="track-control-previous">Zurück</button><span class="grow"></span></div>

  <div class="wizard-body" data-step="3">
    <div class="done-top"><span class="ok"><svg class="svg-icon" viewBox="0 0 16 16" aria-hidden="true"><path d="m3.5 8.5 3 3 6-7"/></svg></span><div><h3>Die Einzelspuren sind frei</h3><p class="hint" id="track-control-found"></p></div></div>
    <dl class="howto">
      <dt><span class="track-button solo" aria-hidden="true">S</span></dt><dd>Nur diese Spur hören. Mehrere S ergeben eine eigene Auswahl.</dd>
      <dt><span class="track-button mute" aria-hidden="true">M</span></dt><dd>Diese Spur stumm schalten.</dd>
      <dt><kbd>1</kbd> … <kbd>9</kbd></dt><dd>Nur diese Tonspur, <kbd>0</kbd> oder „Alle hören“ bringt die Mischung zurück.</dd>
    </dl>
    <p class="hint">S und M stehen jetzt an den Gerätespuren unter dem Video. Bei anderem Tempo als 1× ist wieder die Mischung zu hören.</p>
  </div>
  <div class="wizard-footer" data-step="3"><span class="grow"></span><button class="button fill" type="button" data-close>Fertig</button></div>
</dialog>

${
  app
    ? ""
    : `<dialog id="keyboard-shortcuts" aria-labelledby="keyboard-shortcuts-heading">
  <div class="dialog-header"><h2 id="keyboard-shortcuts-heading">Tastenkürzel</h2><button class="button icon" type="button" data-close aria-label="Schließen">${CLOSE}</button></div>
  <div class="dialog-body"><dl class="keyboard-shortcut-list">
    <dt><kbd>Leertaste</kbd> <kbd>K</kbd></dt><dd>Abspielen / anhalten</dd>
    <dt><kbd>←</kbd> <kbd>→</kbd> · <kbd>F8</kbd> <kbd>F9</kbd></dt><dd>5 Sekunden zurück / vor (wie in Feldspur)</dd>
    <dt><kbd>J</kbd> <kbd>L</kbd></dt><dd>30 Sekunden zurück / vor</dd>
    <dt><kbd>↑</kbd> <kbd>↓</kbd> · « »</dt><dd>zur Zeile davor / danach</dd>
    <dt><kbd>G</kbd></dt><dd>Uhrzeit tippen, etwa 1305, dann <kbd>Enter</kbd></dd>
    <dt><kbd>N</kbd> · <kbd>Umschalt</kbd>+<kbd>N</kbd></dt><dd>nächste / vorige Episode</dd>
    <dt><kbd>F7</kbd> · <kbd>Umschalt</kbd>+<kbd>F7</kbd></dt><dd>langsamer / schneller</dd>
    <dt><kbd>1</kbd> … <kbd>9</kbd> · <kbd>0</kbd></dt><dd>nur diese Tonspur hören · wieder alle (nach der Freigabe der Einzelspuren)</dd>
    <dt><kbd>S</kbd> · <kbd>M</kbd></dt><dd>mit dem Zeiger über einer Gerätespur: nur diese Spur hören · diese Spur stumm</dd>
    <dt><kbd>M</kbd></dt><dd>sonst: Ton aus / an</dd>
    <dt><kbd>F</kbd></dt><dd>Vollbild an / aus (auch Doppelklick ins Video)</dd>
    <dt><kbd>T</kbd></dt><dd>Text läuft mit: an / aus</dd>
    <dt><kbd>+</kbd> <kbd>−</kbd> · Mausrad</dt><dd>Zeitleiste vergrößern / verkleinern; Umschalt+Mausrad verschiebt</dd>
    <dt><kbd>/</kbd> · <kbd>Strg</kbd>+<kbd>F</kbd></dt><dd>suchen; <kbd>Enter</kbd> nächster Treffer, <kbd>Umschalt</kbd>+<kbd>Enter</kbd> voriger</dd>
    ${contextCount ? "<dt><kbd>C</kbd></dt><dd>Kontext zeigen / schließen</dd>" : ""}
    <dt><kbd>Esc</kbd></dt><dd>Suche leeren, Fenster schließen, Vollbild verlassen</dd>
  </dl></div>
</dialog>`
}

<script type="application/json" id="feldspur-daten">${json}</script>`;
  return {
    title,
    css: options.app ? VIEWER_CSS : `${formatFontCSS()}\n${VIEWER_CSS}`,
    body,
    images: lazy ?? [],
    origins: options.app ? sessionTranscript.entries.map((entry) => entry.origin ?? null) : [],
  };
}
