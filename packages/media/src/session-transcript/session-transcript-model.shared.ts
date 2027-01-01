/**
 * What a session transcript consists of: its head, the context before the chronology and the lines of it. Only the model;
 * `session-transcript.ts` puts one together from the project.
 */
import type { Id, MontagePlan, ResolveInput, ResolveResult } from "@feldspur/core";
import type { PlainDateTimeMs, PlainDateTimeRange } from "@feldspur/core/time";

/**
 * Kind of a line of the chronology:
 * - card: interval between episodes (card) or idle gap
 * - episode: head of an episode
 * - start: an audio or video recording begins
 * - photo: photo
 * - diary: diary entry
 * - line: line of a transcription (transcript)
 * - sync: confirmed sharp sound (anchor)
 * - end: end of the montage
 */
export type SessionTranscriptKind = "card" | "episode" | "start" | "photo" | "diary" | "line" | "sync" | "end";

/** Image section for the document: whole photo or frame on a scan page. */
export interface ImageRef {
  sourceId: Id;
  /** Frame in fractions of the page (0 to 1); missing for the whole image. */
  diaryEntryFrame?: { scanPageIndex: number; x: number; y: number; width: number; height: number };
  /** What the image shows, as its alternative text; missing without a description. */
  imageDescription?: string;
}

/**
 * Where a line comes from, so the app can jump from it to editing (room “Vorschau” (preview), issue #131).
 * Goes into no export and not into the montage ID. `plainDateTimeMs` is the point on the timeline at the line.
 */
export type SessionTranscriptEntryOrigin =
  /** Start of a recording, or a photo; `id`: the source. */
  | { kind: "source"; id: Id; isPhoto: boolean; plainDateTimeMs: PlainDateTimeMs }
  /** Transcript line, or a confirmed sharp sound (sync); `id`: the source, `atMediaMs`: the position in it. */
  | { kind: "line" | "sync"; id: Id; atMediaMs: number; plainDateTimeMs: PlainDateTimeMs }
  /** `id`: the diary entry, not its source: only the entry says which place on a scan is meant. */
  | { kind: "diary"; id: Id; plainDateTimeMs: PlainDateTimeMs }
  /** Head of an episode; `plainDateTimeMs` is its start. `episodeNumber` counts from 1, in order of time. */
  | {
      kind: "episode";
      episodeNumber: number;
      plainDateTimeMs: PlainDateTimeMs;
      endPlainDateTimeMs: PlainDateTimeMs;
    };

/** A line of the chronology: in the document a paragraph (`docx.ts`). */
export interface SessionTranscriptEntry {
  /** Position in the montage video, in ms from its start; the time mark is made from it. */
  montageMs: number;
  kind: SessionTranscriptKind;
  /** „10:16:20“, „ca. 10:05 (notiert 10:12)“, „10:17:30–10:40:00“. */
  plainTimeString: string;
  /** Date and time at the session's place as a number (start for spans), for overlays (`PlainDateTimeMs`). */
  plainDateTimeMs?: PlainDateTimeMs;
  /** Bold before the text, e.g. “Foto F-003”; empty for a transcription from only one recording. */
  head: string;
  body: string;
  /** Images below the line: the photo itself or the frames of a diary entry. */
  images: ImageRef[];
  /** Transcription: speaker, also at the front of body (“B1: …”). For the viewer, which highlights them. */
  speaker?: string;
  /**
   * Diary: device and person of the scan page, also in parentheses at the end of `head`. For the document, which writes
   * them behind the text; missing if neither is known.
   */
  diaryDeviceAndPersonName?: string;
  /**
   * Start of a recording: that the montage leaves out its beginning or all of it, and why; also at the end of body. For
   * the preview of the app, which shows the line in short but keeps this sentence.
   */
  montageOmissionText?: string;
  /** Diary: keys of the context items the entry refers to (also at the end of body). */
  contextRefs?: string[];
  /**
   * Diary: the period the entry refers to, as positions in the montage video. With episodes, a boundary inside a
   * skipped gap is placed at the start of its card. Missing if the period has no length in the video. For the viewer,
   * which draws it as a bar in its timeline; goes into no document and not into the montage ID.
   */
  referredRangeMontageMs?: { from: number; to: number };
  /**
   * Diary: the same period as session time, uncut also where the montage skips a part; there exactly if the other is.
   */
  referredPlainDateTimeRange?: PlainDateTimeRange;
  /** Origin of the line; missing for cards and at the end. */
  origin?: SessionTranscriptEntryOrigin;
}

/** Head of the session transcript: details of the session (`FieldSession`) and the identifier of this version. */
export interface SessionTranscriptHeader {
  title: string;
  /** Date of the session, “2026-09-14”. */
  date: string;
  /** The date is not known yet (`isDateUnknown`): `date` is no day in the field, and nothing may show it. */
  isDateUnknown: boolean;
  place: string;
  /** Names of the people assigned a device in the session. */
  researchers: string[];
  /** Name of the reference device (reference clock); null if none is set. */
  reference: string | null;
  /** Short labels of the sources that occur: all with a position on the timeline and all that carry context. */
  sources: string[];
  /** Free fields of the session for the source reference (DOI, project number, …). */
  extra: Record<string, string>;
  /**
   * Identifier of the export in three blocks, e.g. “FS-7KQ2-M9XD-3F8A”. The first two blocks describe the
   * montage (session, kind, position of the sources), the third the text state of the session transcript. Appears in
   * the head of the document, in the viewer and in the document variables. Same state → same identifier.
   */
  montageId: string;
  /**
   * The first two blocks of `getMontageId`, e.g. “FS-7KQ2-M9XD”. This is how the identifier appears overlaid in the
   * video: the video contains no text and need not be rendered again if only the text changes.
   */
  montageVideoId: string;
  /** “Episoden” or “Echtzeit” (episodes or real time). */
  montageModeLabel: string;
  /**
   * Dataset details (issue #206), as far as entered: project, above it the session. Per field label and
   * value in one line. Missing if nothing is entered; then head and montage ID stay as before.
   */
  dataset?: [string, string][];
  /** Number of context items; missing if there are none (then everything stays as before issue #108). */
  contextCount?: number;
}

/**
 * Context item in the session transcript: comes before the first time mark, without time mark and without position in
 * the video. Deliberately no SessionTranscriptEntry: those carry a position in the video and feed the overlays.
 */
export interface SessionTranscriptContext {
  /** Key of the context item; diary entries refer to it through this (`contextRefs`). */
  key: string;
  /** 1 … n in the order of the context items. */
  contextPosition: number;
  /**
   * Bold: “Kontext · Karte 2: Standplan”. The wording “Kontext · ” at the beginning is fixed: it goes into the montage
   * ID. The document writes “Kontext: Karte 2: Standplan”, as the diary entries that refer to it do
   * (`f4-transcript.ts`).
   */
  head: string;
  /** Grey after it: location, person, created, noted, mentioned at. */
  details: string;
  /** Text below (“Kurzform: …”); empty for photos without text. */
  body: string;
  images: ImageRef[];
}

/** The whole session transcript with everything the other files of the export need from it. */
export interface SessionTranscript {
  header: SessionTranscriptHeader;
  /**
   * Plan of the montage from `packages/core`: sections and the conversion of time of day into position in the video.
   */
  plan: MontagePlan;
  /** Episodes named (lines “Episode n”, intervals)? Otherwise only time of day, sources and idle gaps. */
  episodes: boolean;
  entries: SessionTranscriptEntry[];
  /** Context items in their order, before the chronology (empty if there are none). */
  context: SessionTranscriptContext[];
  /** Basis for the montage (positions, sources). */
  timelineInput: ResolveInput;
  /** Computed timeline for `timelineInput`: position of each source, clock of each device. */
  resolvedTimeline: ResolveResult;
}

/**
 * One line of the session transcript as text (without images), its own time mark first. For the marks of the edit list,
 * the montage ID and the fingerprint of an export. The document writes the same details in another order
 * (`f4-transcript.ts`); this one stays as it is, or every montage ID already cited would change.
 */
export function formatEntryText(entry: SessionTranscriptEntry): string {
  const plainTimePrefix = entry.plainTimeString ? `Uhrzeit ${entry.plainTimeString} · ` : "";
  const head = entry.head ? `${entry.head}: ` : "";
  return `${formatTimeMark(entry.montageMs)} ${plainTimePrefix}${head}${entry.body}`;
}

/** MAXQDA/f4 time mark: #hh:mm:ss-z# with tenths of a second. */
export function formatTimeMark(montageMs: number): string {
  const tenthsTotal = Math.max(0, Math.round(montageMs / 100));
  const tenths = tenthsTotal % 10;
  const seconds = Math.floor(tenthsTotal / 10);
  const pad = (value: number) => String(value).padStart(2, "0");
  return `#${pad(Math.floor(seconds / 3600))}:${pad(Math.floor(seconds / 60) % 60)}:${pad(seconds % 60)}-${tenths}#`;
}
