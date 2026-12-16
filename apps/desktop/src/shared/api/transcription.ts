/**
 * Room “Transkription” (transcription): transcript, diary, context and notes on sources.
 *
 * Times: fields ending in `…Ms` are milliseconds. Points on the timeline (fields ending in `…PlainDateTimeMs`) are the
 * date and time at the session's place (`PlainDateTimeMs`,
 * `packages/core/src/time.ts`); points in a recording (`…MediaMs`) count from the start of the file.
 *
 * Part of the interface between UI and main process; overview in `apps/desktop/src/shared/api.ts`. Everything here must
 * be transferable via IPC (JSON-like data only).
 */
import type { PlainDateTimeMs } from "@feldspur/core/time";
import type { SourceKind } from "@feldspur/core";

/** Frame on a scanned page, relative 0 … 1. */
export interface Region {
  /** Page in a multi-page PDF (from 0); for images 0 or omitted. */
  page?: number;
  x: number;
  y: number;
  width: number;
  height: number;
}

/**
 * Form of a diary entry in the session transcript: “Nur Scan” (scan only), “Kurzform” (short form) or “Volltext” (full
 * text).
 */
export type DiaryMode = "scan" | "short" | "full";

/** Page numbering of a diary scan (`setPageNumbering`). */
export interface PageNumberingInput {
  sourceId: string;
  /** Notebook page number; null = do not count. */
  firstPage: number | null;
  spread: boolean;
}

/** A transcript line; `plainDateTimeMs`: where it lies on the timeline (date and time of day), once the source is placed. */
export interface TranscriptView {
  id: string;
  sourceId: string;
  /** Point in the recording */
  atMediaMs: number;
  plainDateTimeMs: PlainDateTimeMs | null;
  speaker: string;
  text: string;
}

/** Work note on a file; `fromMediaMs`/`toMediaMs` = point in the recording, null = whole file. */
export interface SourceNoteView {
  id: string;
  sourceId: string;
  fromMediaMs: number | null;
  toMediaMs: number | null;
  text: string;
  done: boolean;
}

/** Create or change a work note; only fields that are set are taken over. */
export interface SourceNoteInput {
  fromMediaMs?: number | null;
  toMediaMs?: number | null;
  text?: string;
  done?: boolean;
}

/** Change a transcript line; only fields that are set are taken over. */
export interface TranscriptPatch {
  atMediaMs?: number;
  speaker?: string;
  text?: string;
}

/** A diary entry: one or more frames on scanned pages, with noted-at time and typed-up text. */
export interface DiaryEntryView {
  id: string;
  /** Running number in the session, by page and position on the page. */
  number: number;
  /** "10:12" or null */
  notedAt: string | null;
  /** Lookback, if a noted-at time is set. */
  window: { fromPlainDateTimeMs: number; toPlainDateTimeMs: number } | null;
  /** Own lookback in minutes; null = the session's default. */
  lookbackMin: number | null;
  mode: DiaryMode;
  shortText: string;
  fullText: string;
  /** pageNo = notebook page number (by hand or from the scan's numbering), null = unknown. */
  regions: (Region & { sourceId: string; pageLabel: string; pageNo: number | null; pageNoOwn: boolean })[];
  /** Chronology or context (issue #108). */
  role: "timeline" | "context";
  /** Title as a context item; empty = location. */
  title: string;
  /** Free-form “Entstanden” (created) as a context item. */
  contextMade: string;
  /** References to context items (“entry:…”, “source:…”), including resting ones. */
  refs: string[];
  /** Position among the context items (1 … n); null = not context. */
  contextPosition: number | null;
}

/** A context item: deliberately without a time of day, stands in the session transcript before the first time mark. */
export interface ContextView {
  /** “entry:<id>” or “source:<id>”. */
  key: string;
  /** 1 … n in the order of the session transcript. */
  position: number;
  entryId: string | null;
  sourceId: string | null;
  /** Kind of the source (photo, note …) or “diary” for diary entries and texts without a scan. */
  kind: SourceKind;
  /** Own title; empty = none. */
  title: string;
  /** Title or, without a title, the location. */
  name: string;
  /** “Tagebuch T-01 · S. 3”, “Foto F-005, IMG_0007.jpg”, “Text ohne Scan”. */
  find: string;
  personName: string;
  /** Form of the text: scan only, short form, full text; for photos “scan”, for note files “full”. */
  mode: DiaryMode;
  /** Text as it appears in the document (short form, full text or the content of a text file). */
  text: string;
  /** Text can be edited here (text without a scan). */
  textEditable: boolean;
  /** „Entstanden“, freie Angabe. */
  made: string;
  /** Noted-at time of a context entry, “13:05”; null = none. */
  notedAt: string | null;
  /** Where the item would land back in the chronology; null = then “without a time of day”. */
  wouldStartPlainDateTimeMs: number | null;
  /** What this position would come from (“Metadaten”, “Randnotiz”). */
  wouldStartBasis: string;
  /** Can be brought back into the chronology (not for text without a scan). */
  canReturn: boolean;
  /** Dated entries that refer here. */
  mentionedBy: { entryId: string; number: number; notedAt: string; pageId: string | null }[];
  /** Preview: whole image or frame on a page; null = nothing to show. */
  thumb: { sourceId: string; region: Region | null; previewable: boolean; isPdf: boolean } | null;
}

/** Title and “Entstanden” (created) of a context item; only fields that are set are taken over. */
export interface ContextDetails {
  title?: string;
  made?: string;
}

/** Change a diary entry; only fields that are set are taken over. */
export interface DiaryPatch {
  /** Noted-at time as a time of day (“10:12”); empty = remove. */
  notedAt?: string;
  /** Title as a context item. */
  title?: string;
  lookbackMin?: number | null;
  mode?: DiaryMode;
  shortText?: string;
  fullText?: string;
}
