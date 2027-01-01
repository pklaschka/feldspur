/**
 * Room “Transkription” (transcription): transcript, diary, context and notes on sources.
 *
 * Times: fields ending in `…Ms` are milliseconds. Points on the timeline (fields ending in `…PlainDateTimeMs`) are the
 * date and time at the session's place (`PlainDateTimeMs`,
 * `packages/core/src/time.ts`); points in a recording (`…MediaMs`) count from the start of the file.
 *
 * Part of the interface between UI and main process; overview in `apps/desktop/src/shared/api/index.ts`. Everything here must
 * be transferable via IPC (JSON-like data only).
 */
import type { PlainDateTimeMs } from "@feldspur/core/time";
import type { SourceKind } from "@feldspur/core";
import type { RecordingTranscriptImportFormat } from "@feldspur/media";
import type { ContextMode, DiaryEntryKind, DiaryEntryMode, RotationDegrees, Role } from "@feldspur/core/model";

/**
 * Entry mode of a diary entry in the session transcript: “Nur Scan” (scan only), “Kurzform” (short form) or “Volltext”
 * (full text); the list is `DiaryEntryMode` in `packages/core/src/model.ts`.
 */
export type { ContextMode, DiaryEntryMode } from "@feldspur/core/model";

/**
 * Kind of a diary entry (= „Art des Eintrags“): „Mit Uhrzeit“ (`timed`), „Kontext“ (`context`) or „Randnotiz“
 * (`marginNote`); the list is `DiaryEntryKind` in `packages/core/src/model.ts`.
 */
export type { DiaryEntryKind } from "@feldspur/core/model";

/**
 * Format of a transcript file that can be imported (“srt”, “vtt”, “json” or “tsv”); the list is in the import itself.
 */
export type { RecordingTranscriptImportFormat } from "@feldspur/media";

/**
 * What is entered for one scan page in the page numbering (`setScanPageNumbering`): the same shape the core counts
 * with, so the sheet, the main process and the core share one name for it.
 */
export type { ScanPageLabelInput } from "@feldspur/core/diary-page-labels";

/** Frame on a scanned page, relative 0 … 1. */
export interface DiaryEntryFrame {
  /** Scan page in a multi-page PDF (from 0); for images 0 or omitted. */
  scanPageIndex?: number;
  x: number;
  y: number;
  width: number;
  height: number;
}

/** What a transcript file holds for one recording, before anything is imported (`previewRecordingTranscriptImport`). */
export interface RecordingTranscriptImportPreview {
  path: string;
  /** Name of the file without its folder (“C0002_whisper.srt”). */
  fileName: string;
  format: RecordingTranscriptImportFormat;
  /** Lines inside the recording: as many as `importRecordingTranscript` adds. */
  transcriptLineCount: number;
  /** Lines after the end of the recording; `importRecordingTranscript` leaves them out. */
  droppedTranscriptLineCount: number;
  /** Lines with text whose time is missing or cannot be read; `importRecordingTranscript` leaves them out. */
  untimedTranscriptLineCount: number;
  /** Point in the recording of the first line inside it; null without one. */
  firstAtMediaMs: number | null;
  /** Point in the recording of the last line inside it; null without one. */
  lastAtMediaMs: number | null;
  /** At least one of the lines inside the recording names its speaker. */
  hasSpeakers: boolean;
}

/** How a transcript file is imported (`importRecordingTranscript`). */
export interface RecordingTranscriptImportInput {
  importMode: RecordingTranscriptImportMode;
  /** The file, as the preview named it. */
  path: string;
  /** Speaker abbreviation for the lines whose speaker the file does not name; empty = those stay without one. */
  speaker: string;
}

/** Where a transcript line is split into two (`splitTranscriptLine`). */
export interface TranscriptLineSplit {
  firstText: string;
  secondText: string;
  /** Point in the recording of the second line; the first keeps its own. */
  secondAtMediaMs: number;
}

/**
 * A scan page (= „Scanseite“): one image or PDF page of a diary scan (further images of a page, `mainImageId`, are no
 * scan pages of their own).
 */
export interface ScanPageView {
  sourceId: string;
  /** Image or PDF page of the scan, from 0. */
  scanPageIndex: number;
  /** How the page is called in the notebook, entered or counted on (“4”, “8–9”); null = not counted. */
  diaryPageLabel: string | null;
  /** The label entered on this page; null = counted on from the page before. */
  ownDiaryPageLabel: string | null;
  /** The page shows a double page (entered or like the page before). */
  isScanSpread: boolean;
  /** How far the page is shown turned, in degrees clockwise: 0, 90, 180 or 270. */
  rotationDegrees: RotationDegrees;
  /** Marked „Auf dieser Scanseite steht kein Eintrag“. */
  hasNoDiaryEntry: boolean;
  /** Entries with a frame on this page, in reading order. */
  diaryEntryIds: string[];
  /** Of `diaryEntryIds`, those only continued here (their first frame is on an earlier page). */
  continuedDiaryEntryIds: string[];
  state: ScanPageState;
}

/** Where a diary entry probably goes on (= „Fortsetzung“), asked as long as nobody said yes or no. */
export interface DiaryEntryContinuation {
  /** The scan of the next scan page (the same scan for the next PDF page). */
  nextSourceId: string;
  nextScanPageIndex: number;
  /** Label of the next scan page; null = not counted. */
  nextDiaryPageLabel: string | null;
}

/**
 * A transcript line; `plainDateTimeMs`: where it is on the timeline (date and time of day), once the source is placed.
 */
export interface TranscriptLineView {
  id: string;
  sourceId: string;
  /** Point in the recording */
  atMediaMs: number;
  plainDateTimeMs: PlainDateTimeMs | null;
  speaker: string;
  text: string;
  /** Imported and not read yet (= marked at the edge of the line). */
  isUnreadImport: boolean;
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
export interface TranscriptLinePatch {
  atMediaMs?: number;
  speaker?: string;
  text?: string;
}

/** A diary entry: one or more frames on scanned pages, with noted-at time and typed-up text. */
export interface DiaryEntryView {
  id: string;
  /** Which entry of the session it is, from 1: they are counted by page and position on the page. */
  diaryEntryNumberInSession: number;
  /** The time the entry was noted, to the minute ("10:12"); null = not noted. */
  notedAtPlainTimeString: string | null;
  /** The stretch the entry looks back on, ending at its noted-at time; null without a noted-at time. */
  lookbackRange: { startPlainDateTimeMs: number; endPlainDateTimeMs: number } | null;
  /** Own lookback in minutes; null = the session's default. */
  lookbackMinutes: number | null;
  diaryEntryMode: DiaryEntryMode;
  shortText: string;
  fullText: string;
  /**
   * The frames, each on its scan, in the order they were drawn. `diaryPageNumber` = notebook page number entered by
   * hand on the frame, null = none; `diaryPageLabel` = the label of the page the frame is on (by hand, or from the
   * scan's numbering, on a double page the half), null = not counted.
   */
  frames: (DiaryEntryFrame & { sourceId: string; diaryPageNumber: number | null; diaryPageLabel: string | null })[];
  /** Chronology or context (issue #108). */
  role: Role;
  /** „Mit Uhrzeit“, „Kontext“ or „Randnotiz“ (derived from `role` and `marginNoteOfDiaryEntryId`). */
  diaryEntryKind: DiaryEntryKind;
  /** For a margin note: the entry with a time it belongs to; null otherwise. */
  marginNoteOfDiaryEntryId: string | null;
  /** The margin notes belonging to this entry, in reading order. */
  marginNoteIds: string[];
  /** The researcher said the entry ends on its page (= „Nein, der Eintrag endet hier“). */
  isEndConfirmed: boolean;
  /**
   * Whether it has been decided how much of the entry is typed up as text (= „abgetippt“): scan only, short form or
   * full text.
   */
  isTranscribed: boolean;
  /**
   * Short label as on the time axis: scan and which of its entries this is in reading order (“T-02 · 2”), for context
   * “K” and its position (“K 2”), without a scan “T” and which of the entries without a scan (“T · 1”).
   */
  label: string;
  /**
   * Set while it is asked whether the entry goes on (= „Geht der Eintrag auf S. 4 weiter?“): its last frame reaches the
   * bottom edge (`CONTINUATION_EDGE` in `packages/core/src/diary-page-labels.ts`), there is a next scan page without a
   * frame of the entry, and nobody confirmed that it ends here. null otherwise.
   */
  continuation: DiaryEntryContinuation | null;
  /** Title as a context item; empty = location. */
  title: string;
  /** Free-form “Entstanden” (created) as a context item. */
  contextMade: string;
  /** References to context items (“entry:…”, “source:…”), including resting ones. */
  refs: string[];
  /** Position among the context items (1 … n); null = not context. */
  contextPosition: number | null;
}

/** A context item: deliberately without a time of day, listed in the session transcript before the first time mark. */
export interface ContextView {
  /** “entry:<id>” or “source:<id>”. */
  key: string;
  /** 1 … n in the order of the session transcript. */
  contextPosition: number;
  diaryEntryId: string | null;
  sourceId: string | null;
  /** Kind of the source (photo, note …) or “diary” for diary entries and texts without a scan. */
  sourceKind: SourceKind;
  /** Own title; empty = none. */
  title: string;
  personName: string;
  /** Mode of the text: scan only, short form, full text; for photos “scan”, for note files “full”. */
  contextMode: ContextMode;
  /** Text as it appears in the document (short form, full text or the content of a text file). */
  text: string;
  /** Text can be edited here (text without a scan). */
  textEditable: boolean;
  /** Free-form “Entstanden” (created). */
  made: string;
  /** Noted-at time of a context entry, “13:05”; null = none. */
  notedAtPlainTimeString: string | null;
  /** Where the item would land back in the chronology; null = then “without a time of day”. */
  wouldStartPlainDateTimeMs: number | null;
  /** Can be brought back into the chronology (not for text without a scan). */
  canReturn: boolean;
  /**
   * Diary entries with a time that refer here, each with its short label (“T-02 · 2”); `scanId`: the scan of their
   * first frame, null without a scan.
   */
  mentionedBy: {
    diaryEntryId: string;
    diaryEntryLabel: string;
    notedAtPlainTimeString: string;
    scanId: string | null;
  }[];
  /** Preview: whole image or a frame on a scan page; null = nothing to show. */
  thumbnail: { sourceId: string; frame: DiaryEntryFrame | null; previewable: boolean; isPDF: boolean } | null;
}

/** Title and “Entstanden” (created) of a context item; only fields that are set are taken over. */
export interface ContextDetails {
  title?: string;
  made?: string;
}

/** Change a diary entry; only fields that are set are taken over. */
export interface DiaryEntryPatch {
  /** Noted-at time as a time of day (“10:12”); empty = remove. */
  notedAtPlainTimeString?: string;
  /** Title as a context item. */
  title?: string;
  lookbackMinutes?: number | null;
  diaryEntryMode?: DiaryEntryMode;
  shortText?: string;
  fullText?: string;
}

/** How an imported transcript (`importRecordingTranscript`) joins the lines a recording already has. */
const RECORDING_TRANSCRIPT_IMPORT_MODES = {
  /** The imported lines join the existing ones in the order of their time (= „Dazwischen einordnen“). */
  append: true,
  /** The imported lines take the place of the existing ones (= „Mitschrift ersetzt“). */
  replace: true,
} as const satisfies Record<string, true>;

/** How an imported transcript joins the existing lines: a key of `RECORDING_TRANSCRIPT_IMPORT_MODES`. */
export type RecordingTranscriptImportMode = keyof typeof RECORDING_TRANSCRIPT_IMPORT_MODES;

/** Whether a scan page still needs work in the task “Tagebuch” (= „noch offen“) or is done. */
const SCAN_PAGE_STATES = {
  /** Neither a frame nor marked as empty, or an entry “Mit Uhrzeit” begins here without a time. */
  open: true,
  /** Every entry beginning here has its time or is context or a margin note, or the page is marked as empty. */
  done: true,
} as const satisfies Record<string, true>;

/** The state of a scan page: a key of `SCAN_PAGE_STATES`. */
export type ScanPageState = keyof typeof SCAN_PAGE_STATES;
