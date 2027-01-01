/**
 * `SessionView`: the whole session as the UI shows it. The main process rebuilds the view after every change
 * (`apps/desktop/src/main/view/view.ts`) and sends it back as the reply. Plus replies that bring a new view along: the
 * result of collecting and the history (undo).
 *
 * Times: fields ending in `…Ms` are milliseconds. Points on the timeline (fields ending in `…PlainDateTimeMs`) are the
 * date and time at the session's place (`PlainDateTimeMs`,
 * `packages/core/src/time.ts`); points in a recording (`…MediaMs`) count from the start of the file.
 *
 * Part of the interface between UI and main process; overview in `apps/desktop/src/shared/api/index.ts`. Everything here must
 * be transferable via IPC (JSON-like data only).
 */
import type { WireError } from "@feldspur/core/errors";
import type { ChangeStep, DatasetInfo, FieldSession } from "@feldspur/core";
import type { ImportWarningKind, ScanTally } from "@feldspur/media";
import type { ConflictGroupView, SourceView } from "./material.ts";
import type { AnchorView, DeviceView, ProposalView } from "./clocks.ts";
import type { ProjectInfo } from "./project.ts";
import type { EpisodeView, GapView } from "./timeline.ts";
import type { ContextView, DiaryEntryView, ScanPageView, SourceNoteView, TranscriptLineView } from "./transcription.ts";

/** Where a file was on the timeline before the change that moved it (`SessionView.placementsBeforeChange`). */
export interface PlacementBeforeChangeView {
  sourceId: string;
  startPlainDateTimeMs: number;
}

/**
 * The whole session as the UI shows it. Almost every call that changes something replies with a fresh `SessionView`
 * (`getSessionView`, `apps/desktop/src/main/view/view.ts`); the UI replaces its state with it.
 */
export interface SessionView {
  session: FieldSession;
  /** All sources, sorted by position on the timeline (without time last). */
  sources: SourceView[];
  /** All devices, including those without a clock of their own (diary). */
  allDevices: DeviceView[];
  /** Devices with a clock that need to be synced. */
  devices: DeviceView[];
  /** Anchor suggestions still open (“Abgleichen” step, sync). */
  proposals: ProposalView[];
  /** Similar conflicts of several files of one device. */
  conflictGroups: ConflictGroupView[];
  /** Accepted and manually set anchors. */
  anchors: AnchorView[];
  /**
   * The files moved on the timeline by the change that returned this view, each with where it was before: what the time
   * axis draws as outlines right after a clock was synced. Empty in a view that is not the reply to a change of the
   * session's files (reading, undo, redo, calls that reply with more than the view).
   */
  placementsBeforeChange: PlacementBeforeChangeView[];
  /** Diary entries in reading order: by scan, scan page and place on it; entries without a scan last. */
  diaryEntries: DiaryEntryView[];
  /**
   * Every scan page of every diary scan (= „Scanseiten“), by scan and page. A PDF whose pages are not counted yet shows
   * its first page only, until the count read in the background arrives with a new view.
   */
  scanPages: ScanPageView[];
  /** Context items in the order of the session transcript (issue #108). */
  context: ContextView[];
  /** Transcript of all audio and video sources, sorted by point per source. */
  transcriptLines: TranscriptLineView[];
  /** Work notes on the session's files. */
  sourceNotes: SourceNoteView[];
  /** Default lookback of the session in minutes. */
  diaryLookbackMinutes: number;
  /** null = episodes off (session.episodes) or audio tracks not analysed yet */
  episodes: EpisodeView[] | null;
  gaps: GapView[];
  /** Number of manual adjustments (boundaries moved, mini episodes). */
  episodeEditCount: number;
  /** This many of the `recordingWithSoundCount` recordings are already analysed. */
  analyzedCount: number;
  /** Number of audio and video sources that have sound; a video without an audio track does not count. */
  recordingWithSoundCount: number;
  /**
   * Dataset details for the whole project (issue #206). The session details show them as defaults below the fields the
   * session can override.
   */
  projectDataset: DatasetInfo;
}

/** What `importPaths` replies: taken over or cancelled. */
export type ImportResult = ImportOutcome | ImportCancelled;

/** Where an undone step changed something, so that “Zeigen” (show) can jump there. */
export type HistoryTarget =
  | {
      kind: "transcriptLine" | "note" | "source";
      sourceId: string;
      /** Point in the file (transcript, note). */
      atMediaMs?: number;
    }
  | {
      kind: "diaryEntry";
      /** The diary entry; “Zeigen” leads to it like the search does. */
      diaryEntryId: string;
      /** The scan its first frame is on; `null` for an entry without a scan (= „Eintrag ohne Scan“). */
      sourceId: string | null;
    }
  | {
      kind: "scanPage";
      /** The diary scan; “Zeigen” leads to its scan page in the task “Tagebuch” (page numbering, no entry, turning). */
      sourceId: string;
      /** Which scan page of the scan, counted from 0 (`ScanPageView.scanPageIndex`). */
      scanPageIndex: number;
    }
  | {
      kind: "decision";
      /**
       * The file whose decision changed (= „Entscheidung festhalten“, „Lage passt“, „Entscheidung zurücknehmen“);
       * “Zeigen” leads to its point in the task “Zu entscheiden”, not to the file in the material.
       */
      sourceId: string;
    };

/** Reply to moving files into another session. */
export interface SessionMoved {
  /** The session the files were in, as it is now. */
  sessionView: SessionView;
  /** The project: a new session may have come with the move. */
  project: ProjectInfo;
  /** The session the files are in now. */
  sessionId: string;
}

/** Newly collected files that fall on another day than their session. */
export interface OtherDate {
  /** The calendar day, “2026-09-15”. */
  plainDateString: string;
  /** The files of that day. */
  sourceIds: string[];
}

/** Reply to undo/redo. */
export interface HistoryResult {
  /** Label of the step; null if there was none. */
  label: string | null;
  project: ProjectInfo;
  sessionView: SessionView | null;
  historyTarget: HistoryTarget | null;
}

/** A step of the change log (= „Änderungsprotokoll“) with the sessions it concerns. */
export interface ChangeLogStep extends ChangeStep {
  /**
   * Ids of the sessions the step changed something in: the session itself, a row with its `session_id` or a row on one
   * of its sources. Empty for a step on the whole project (dataset details, researchers).
   */
  sessionIds: string[];
}

/** Which steps of the change log to fetch: a page, narrowed to one session and to a search if given. */
export interface ChangeLogRequest {
  /** At most this many steps. */
  limit: number;
  /** Only steps before this step number (the oldest step of the page before); none for the newest steps. */
  before?: number;
  /** Only steps that concern this session. */
  sessionId?: string;
  /** Only steps whose texts contain this, ignoring case: label, area, field, values before and after. */
  query?: string;
}

/** What reading could not find out about one file that was taken over. */
export interface ImportedFileWarning {
  /** The file in the session, so that the UI can tell whether the finding still applies. */
  sourceId: string;
  fileName: string;
  warningKind: ImportWarningKind;
}

/** Collecting cancelled: nothing was taken over. */
interface ImportCancelled {
  cancelled: { read: number; total: number };
}

/** Result of collecting. */
interface ImportOutcome {
  /** Newly created sources. */
  added: number;
  /** Files already present (same checksum), not added again. */
  duplicates: number;
  /** Of those: already present, original was missing, now linked to the new file. */
  relinked: number;
  /** GoPro chapters that were linked automatically: so many files now continue the chapter before. */
  linkedGoProChapterCount: number;
  /** Newly added sources per kind, with devices and time span according to device time (issue #197). */
  found: ScanTally;
  /** What reading could not find out about files that were taken over, one entry per file and finding. */
  warnings: ImportedFileWarning[];
  /**
   * Unreadable files and folders, skipped: an aggregate error (`main/ipc/sessions.filesSkipped`) with one individual
   * error per entry; null if everything was readable. Travels as part of the reply, not as a thrown error: the UI turns
   * it into a `FeldspurError` with `restoreFromWire` before showing it.
   */
  skipped: WireError | null;
  /** Paths of the skipped files and folders, for “Erneut versuchen” (try again); empty if nothing was skipped. */
  skippedPaths: string[];
  /** New files that fall on another day than the session, by day; empty if all are from the session's day. */
  otherDates: OtherDate[];
  sessionView: SessionView;
}
