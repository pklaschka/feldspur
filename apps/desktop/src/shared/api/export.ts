/**
 * Room “Ausgabe” (export): the defaults of an export, what the room shows of a session, the running export and how it
 * ended (session and project), and the check of an export folder.
 *
 * Part of the interface between UI and main process; overview in `apps/desktop/src/shared/api/index.ts`. Everything here must
 * be transferable via IPC (JSON-like data only).
 */
import type { WireError } from "@feldspur/core/errors";
import type { ExportSettings } from "@feldspur/core";
import type { PlainDateTimeMs } from "@feldspur/core/time";
import type {
  StaleExportReason,
  ExportFileKind,
  ExportFileProgress,
  ExportStep,
  MontagePosition,
  PlannedExportFile,
} from "@feldspur/media";
import type { OriginalsCheck } from "./originals.ts";

export type { ProjectExportDefaults, ExportSettings } from "@feldspur/core";
export type {
  ChangedFileDetail,
  ChangedSessionPart,
  StaleExportReason,
  ExportFileKind,
  ExportFileNextAction,
  ExportFileProgress,
  ExportFileState,
  ExportSettingChange,
  ExportSpaceNeed,
  ExportStatus,
  ExportStep,
  MontagePosition,
  OverlayFrame,
  OverlayHeader,
  PlannedExportFile,
} from "@feldspur/media";
export type { MontageFormat, MontageQuality } from "@feldspur/media/layout";

/** What a single export does differently from the project's defaults, which stay as they are. */
export type SessionExportOverrides = Partial<Pick<ExportSettings, "videoHeight">>;

/**
 * What one export of a session may deviate in, this one time; the project's defaults (`ProjectExportDefaults`) say the
 * rest and stay as they are.
 */
export interface SessionExportRequest {
  /**
   * Into this folder instead of the project's export folder: the one chosen for this one time, or the one of the failed
   * or held export that is tried again. The main process takes no other folder than these.
   */
  targetExportFolder?: string;
  /** Skip findings about the originals (“Trotzdem ausgeben”); missing required originals still stop it. */
  acceptOriginals?: boolean;
  /** Write every file, also those that could stay in the folder (“Trotzdem alles neu schreiben”). */
  rewriteAll?: boolean;
  /** One-off deviation from the defaults (“Dieses Mal in 540p ausgeben”). */
  overrides?: SessionExportOverrides;
}

/** Which export of the overview the outcome kept in the main process is about. */
export interface SessionExportOutcomeMatch {
  /** The outcome that was compared (`SessionExportOutcome.outcomeId`); nothing is said about any other. */
  matchedOutcomeId: string;
  matchedExport: OutcomeMatchedExport;
}

/** Everything the room “Ausgabe” shows of a session while no export of it runs. */
export interface SessionExportOverview {
  exportability: SessionExportability;
  /**
   * The folder the next export goes into this one time instead of the project's export folder; null: into that, also
   * while an export of the session into the export folder runs or its stop is still shown. While there is one,
   * everything below that speaks of the export folder is about this folder.
   */
  oneTimeExportFolder: string | null;
  /**
   * The folder the next export writes: the export folder and the session's subfolder in it; null while no export folder
   * is chosen. `folderName` is null while the session's date waits for its material: the name begins with it.
   */
  sessionExportFolder: { parentFolder: string; folderName: string | null } | null;
  exportFolderReadiness: ExportFolderReadiness;
  /** Montage ID of the state as it is now, all three blocks. */
  montageId: string;
  /** One entry per kind of file, in the order of the list. */
  plannedExportFiles: PlannedExportFile[];
  /** Length of the montage with the defaults. */
  montageDurationMs: number;
  /** Whether the session forms episodes; without them “Nach Episoden” cannot be chosen. */
  formsEpisodes: boolean;
  /** Lines of the session transcript, each with a time mark. */
  sessionTranscriptLineCount: number;
  /** Date and time of its first line with a time of day; null: none has one. */
  firstSessionTranscriptLinePlainDateTimeMs: PlainDateTimeMs | null;
  /**
   * Estimates for the montage video with the defaults, also while it is not chosen. `sizeBytes` includes the device
   * tracks if they are chosen; `renderDurationMs` is null until this computer has rendered a montage video.
   */
  montageVideoEstimate: { sizeBytes: number; renderDurationMs: number | null };
  /** How long the next export takes with what it writes; null until this computer has rendered a montage video. */
  nextExportDurationMs: number | null;
  /**
   * The last export into the export folder; null: nothing of this session is there yet. While no export folder is
   * chosen, the last export wherever it went.
   */
  lastExport: LastSessionExport | null;
  /**
   * The session's last export if it went into another folder, which is still there: the export folder was changed
   * since, or the export went elsewhere one time. Null: there is none.
   */
  lastExportElsewhere: LastSessionExport | null;
  /**
   * Which of the exports named here how the last one ended is about. The main process compares their folders, because
   * only it can tell two spellings of one folder from two folders (`isSamePath` needs Node); and it says so together
   * with the folders, so the comparison never belongs to a folder chosen before. Null: about none of them, for example
   * because another folder has been chosen since, or there is no outcome.
   */
  outcomeMatch: SessionExportOutcomeMatch | null;
}

/** The last export of a session into a folder, compared with the session and the defaults as they are now. */
export interface LastSessionExport {
  /** ISO time (UTC). */
  exportedAt: string;
  /** The session's folder it was written into. */
  folder: string;
  montageId: string;
  fileCount: number;
  totalSizeBytes: number;
  /** Size per kind of file, as exported; kinds it did not hold are missing. */
  sizeBytesByExportFileKind: Partial<Record<ExportFileKind, number>>;
  /** How long it took; null for exports from before v0.6.0. */
  tookDurationMs: number | null;
  /** Kinds of the files that are in the folder now, for the links to them (viewer, checksum list, LIESMICH). */
  exportFileKindsInFolder: ExportFileKind[];
  /** Files of it that are no longer in the folder. */
  missingFileNames: string[];
  /** Empty: the folder matches the session and the defaults (“aktuell”), unless files are missing. */
  staleReasons: StaleExportReason[];
  /** Which part of the montage ID differs from the exported one: the two blocks of the video, the one of the text. */
  montageIdChange: { videoBlocks: boolean; textBlock: boolean };
}

/** How far the running export of a session has come. */
export interface ExportProgress {
  /** The running work step; the UI writes its name. What `done` and `total` count depends on it (`EXPORT_STEPS`). */
  exportStep: ExportStep;
  done: number;
  total: number;
  /** Files of this export with their state (issue #199); null while checking, before anything is written. */
  exportFiles: ExportFileProgress[] | null;
  /** Only in the step `montageVideo`: segment and time of day of the field day where the montage currently is. */
  montagePosition: MontagePosition | null;
}

/** What the originals check at the start of an export found, for the row “Originale geprüft”. */
export interface OriginalsCheckCounts {
  unchangedCount: number;
  missingCount: number;
  changedCount: number;
}

/**
 * The export that runs, of one session or of all. The main process holds it and says it in full whenever it changes
 * (`onExportRun`, `getExportRun`); at most one runs at a time.
 */
export interface ExportRun {
  exportRunKind: ExportRunKind;
  /** The session being exported right now; null between two sessions and while the shared files are written. */
  sessionId: string | null;
  /** “Abbrechen” was asked for and the run is winding down. */
  isCancelling: boolean;
  /** Of the session being exported; null before the first report. */
  exportProgress: ExportProgress | null;
  /** Of the session being exported; null until its originals are checked. */
  originalsCheckCounts: OriginalsCheckCounts | null;
  /** Share of the whole run that is done, 0 to 1, for the bars; weighted by expected time, never going back. */
  doneFraction: number;
  /** Null while it cannot be said. */
  remainingDurationMs: number | null;
  /**
   * Only for the run of all sessions (`project`): the chosen sessions in order and how each ended so far (`pending`:
   * not yet).
   */
  projectSessions: SessionInProjectExportOutcome[] | null;
}

/**
 * What the project's defaults said when an export started. How it ended says something about the next one only as long
 * as they still say so: a new export folder is a new start.
 */
export interface ExportStartDefaults {
  exportFolder: string | null;
  videoHeight: number;
}

/** What a stopped export was asked for, so that the next attempt can ask for the same. */
export interface StoppedExportTarget {
  /** The folder this export went into. */
  targetExportFolder: string;
  /** What it did differently from the defaults (“Dieses Mal in 540p ausgeben”); missing: nothing. */
  overrides?: SessionExportOverrides;
}

/**
 * How an export of a session ended, before `SessionExportOutcome` adds its id and what the defaults said at its start.
 */
export type SessionExportOutcomeWithoutStartDefaults =
  | {
      /** Finished. */
      outcomeKind: "written";
      folder: string;
      tookDurationMs: number;
      /** For the row “Originale geprüft”. */
      originalsCheckCounts: OriginalsCheckCounts | null;
      /**
       * The folder of the session's export before this one, if that is next to `folder` under another name and is still
       * there: the session was renamed or got another date, or the folder has a name from before v0.6.0. Feldspur does
       * not delete it. Null: there is none.
       */
      formerSessionExportFolder: string | null;
    }
  /**
   * Cancelled; finished files stay in the folder. `exportFiles` is empty if it was cancelled before it was clear what
   * would be written.
   */
  | ({ outcomeKind: "cancelled"; exportFiles: ExportFileProgress[] } & StoppedExportTarget)
  /** The originals check found something; nothing has been written. */
  | ({ outcomeKind: "held"; originalsCheck: OriginalsCheck } & StoppedExportTarget)
  | ({
      outcomeKind: "failed";
      error: WireError;
      /** Empty if it failed before writing. */
      exportFiles: ExportFileProgress[];
      /** For errors about space: how much is missing, if known. */
      missingBytes: number | null;
      /**
       * The file or folder in which the person can clear what stopped the export (`showPathToFix`): a file of their own
       * in the way, one open in another program, a folder without write access. Null: there is nothing to do in a
       * folder.
       */
      pathToFix: string | null;
    } & StoppedExportTarget);

/**
 * How the last export of a session ended, as far as the room still has something to say. The main process keeps it
 * until the next export of the session, `dismissSessionExportOutcome` or the project closes.
 */
export type SessionExportOutcome = SessionExportOutcomeWithoutStartDefaults & {
  /** Tells this outcome from every other one, so that `SessionExportOverview.outcomeMatch` can name it. */
  outcomeId: string;
  startDefaults: ExportStartDefaults;
};

/** How the export of one session ended, with what the UI says about it. */
export type ProjectExportSessionOutcome =
  | {
      outcomeKind: "held";
      /** Originals that are missing or unreadable and needed: “Trotzdem ausgeben” (export anyway) does not help. */
      blockingOriginalCount: number;
      /** Originals that are changed or missing in a way that “Trotzdem ausgeben” may accept. */
      warningOriginalCount: number;
    }
  | { outcomeKind: "failed"; error: WireError }
  | { outcomeKind: "empty"; nothingToExportReason: NothingToExportReason }
  | { outcomeKind: Exclude<ProjectExportSessionOutcomeKind, "held" | "failed" | "empty"> };

/** A session in the result of “Alle Einsätze ausgeben…” (export all sessions, issue #209). */
export interface SessionInProjectExportOutcome {
  sessionId: string;
  title: string;
  /** Calendar day, "2026-09-14"; `null` while it waits for the material (`FieldSession.isDateUnknown`). */
  plainDateString: string | null;
  outcome: ProjectExportSessionOutcome;
}

/**
 * Result of “Alle Einsätze ausgeben…” (export all sessions): the project folder and what became of each chosen session.
 */
export interface ProjectExportOutcome {
  /** The project folder. */
  folder: string;
  /** The chosen sessions, by date. */
  sessions: SessionInProjectExportOutcome[];
  /**
   * The folder contains every chosen session in its current state, and the shared LIESMICH (readme) describes them;
   * there is one only then.
   */
  isComplete: boolean;
  /** Top-level files that were written (LIESMICH, metadata). */
  files: string[];
  /**
   * Why the export folder itself could not be used; null if it could. If every session is `pending`, nothing has
   * begun: the folder is gone, not writable, or holds files that are not Feldspur's own. Otherwise each session's own
   * outcome applies, and only the shared LIESMICH and what belongs next to it could not be written.
   */
  exportFolderError: WireError | null;
  /** For `exportFolderError`: the file or folder in which the person can clear it (`showPathToFix`); otherwise null. */
  pathToFix: string | null;
}

/** Request for “Alle Einsätze ausgeben” (export all sessions): the project's defaults say the rest. */
export interface ProjectExportRequest {
  sessionIds: string[];
  /** Sessions for which findings about the originals are skipped. */
  acceptOriginalsSessionIds?: string[];
}

/** A session in the dialog “Alle Einsätze ausgeben”. */
export interface SessionInProjectExportOverview {
  sessionId: string;
  title: string;
  /** Calendar day, "2026-09-14"; `null` while it waits for the material (`FieldSession.isDateUnknown`). */
  plainDateString: string | null;
  exportState: ProjectExportState;
  /** For `empty`: why; otherwise null. */
  nothingToExportReason: NothingToExportReason | null;
  /**
   * Estimated size of its export with the defaults: montage video and copies of the originals. Null for `empty`, and if
   * the defaults choose neither: the small files alone are not estimated.
   */
  sizeBytes: number | null;
  /**
   * Size of what its export deletes from the session's folder because the defaults no longer choose it; null: it
   * deletes nothing.
   */
  deletedSizeBytes: number | null;
  /** Estimated duration of its export; null for `empty` and until this computer has rendered a montage video. */
  exportDurationMs: number | null;
}

/** What the dialog “Alle Einsätze ausgeben” shows before it starts. */
export interface ProjectExportOverview {
  /** The project's export folder; null: none chosen yet. */
  exportFolder: string | null;
  exportFolderReadiness: ExportFolderReadiness;
  /** All sessions of the project, by date. */
  sessions: SessionInProjectExportOverview[];
}

/**
 * A check of an export folder against its checksum list that runs (“Prüfsummen einer Ausgabe prüfen…”). The main
 * process holds it and says it in full whenever it changes (`onExportFolderCheckRun`, `getExportFolderCheckRun`); at
 * most one runs at a time.
 */
export interface ExportFolderCheckRun {
  folder: string;
  /** Files of the checksum list read so far, and how many it lists. */
  doneCount: number;
  totalCount: number;
  /** “Abbrechen” was asked for; it is over once reading has stopped. */
  isCancelling: boolean;
}

/** Whether a session has something to export. */
const SESSION_EXPORTABILITIES = {
  exportable: true,
  /** No source has a time of day. */
  nothingTimed: true,
  /** There is only context, nothing on the timeline. */
  onlyContext: true,
  /**
   * Something is on the timeline, but the montage would be nothing but left-out pauses: every episode was taken out by
   * hand. (Recordings in which Feldspur finds no sound form one episode.)
   */
  onlyPauses: true,
  /**
   * Something has a time of day, but the date follows the material, and nothing in the session says the day yet
   * (`FieldSession.isDateUnknown`). Folder, documents and metadata would carry an invented day.
   */
  dateMissing: true,
} as const satisfies Record<string, true>;
/** Whether a session has something to export: a key of `SESSION_EXPORTABILITIES`. */
export type SessionExportability = keyof typeof SESSION_EXPORTABILITIES;

/** Why “Alle Einsätze ausgeben” (export all sessions) has nothing to export for a session. */
const NOTHING_TO_EXPORT_REASONS = {
  /** Neither a file nor an entry of the diary. */
  noMaterial: true,
  nothingTimed: SESSION_EXPORTABILITIES.nothingTimed,
  onlyContext: SESSION_EXPORTABILITIES.onlyContext,
  onlyPauses: SESSION_EXPORTABILITIES.onlyPauses,
  dateMissing: SESSION_EXPORTABILITIES.dateMissing,
} as const satisfies Record<string, true>;
/** Why a session has nothing to export: a key of `NOTHING_TO_EXPORT_REASONS`. */
export type NothingToExportReason = keyof typeof NOTHING_TO_EXPORT_REASONS;

/** What came of asking for a folder for one export (“Einmalig in anderen Ordner ausgeben…”). */
const ONE_TIME_EXPORT_FOLDER_ANSWERS = {
  /** The session's next export goes there. */
  chosen: true,
  /** It is the project's export folder: there is nothing to do differently. */
  isExportFolder: true,
  /** The folder dialog was cancelled; everything stays as it was. */
  cancelled: true,
} as const satisfies Record<string, true>;
/** What came of asking for a folder for one export: a key of `ONE_TIME_EXPORT_FOLDER_ANSWERS`. */
export type OneTimeExportFolderAnswer = keyof typeof ONE_TIME_EXPORT_FOLDER_ANSWERS;

/** The state of the project's export folder on this computer. */
const EXPORT_FOLDER_READINESS = {
  ready: true,
  /** Not there: the project comes from another computer, or a drive is unplugged. */
  missing: true,
  notWritable: true,
  /** The project has no export folder yet; “Ausgeben” asks for one first. */
  notChosen: true,
} as const satisfies Record<string, true>;
/** The state of the project's export folder: a key of `EXPORT_FOLDER_READINESS`. */
export type ExportFolderReadiness = keyof typeof EXPORT_FOLDER_READINESS;

/** The exports of an overview that how the session's last export ended (`SessionExportOutcome`) can be about. */
const OUTCOME_MATCHED_EXPORTS = {
  /** It stopped (held, failed or cancelled), and the next export goes into the same folder. */
  nextExport: true,
  /** It was written, and it is `lastExport`. */
  lastExport: true,
  /** It was written, and it is `lastExportElsewhere`. */
  lastExportElsewhere: true,
} as const satisfies Record<string, true>;
/** Which export of the overview an outcome is about: a key of `OUTCOME_MATCHED_EXPORTS`. */
export type OutcomeMatchedExport = keyof typeof OUTCOME_MATCHED_EXPORTS;

/** What an export runs for. */
const EXPORT_RUN_KINDS = {
  /** One session, from its room “Ausgabe”. */
  session: true,
  /** “Alle Einsätze ausgeben” (export all sessions): the chosen sessions one after the other. */
  project: true,
} as const satisfies Record<string, true>;
/** What an export runs for: a key of `EXPORT_RUN_KINDS`. */
export type ExportRunKind = keyof typeof EXPORT_RUN_KINDS;

/** How the export of one session ended in “Alle Einsätze ausgeben…” (export all sessions). */
const PROJECT_EXPORT_SESSION_OUTCOME_KINDS = {
  /** Newly exported. */
  written: true,
  /** Already in the folder in its current state; nothing was written. */
  unchanged: true,
  /** Nothing to export (`nothingToExportReason`). */
  empty: true,
  /** The originals check found something; the person decides (“Trotzdem ausgeben”). */
  held: true,
  /** An error stopped it (`error`). */
  failed: true,
  /** Cancelled while it ran. */
  cancelled: true,
  /** Not started yet, or not started any more after a cancel. */
  pending: true,
} as const satisfies Record<string, true>;

/** In which way the export of one session ended: a key of `PROJECT_EXPORT_SESSION_OUTCOME_KINDS`. */
export type ProjectExportSessionOutcomeKind = keyof typeof PROJECT_EXPORT_SESSION_OUTCOME_KINDS;

/** Whether a session needs exporting, in the dialog “Alle Einsätze ausgeben”. */
const PROJECT_EXPORT_STATES = {
  /** Is in the export folder and matches the session and the defaults. */
  current: true,
  never: true,
  stale: true,
  /** Nothing to export (`nothingToExportReason`). */
  empty: true,
} as const satisfies Record<string, true>;
/** Whether a session needs exporting: a key of `PROJECT_EXPORT_STATES`. */
export type ProjectExportState = keyof typeof PROJECT_EXPORT_STATES;
