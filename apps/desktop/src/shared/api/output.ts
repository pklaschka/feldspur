/**
 * Rooms “Vorschau” (preview) and “Ausgabe” (output): requests and result of an export (session and project), its
 * progress and the montage preview.
 *
 * Part of the interface between UI and main process; overview in `apps/desktop/src/shared/api.ts`. Everything here must
 * be transferable via IPC (JSON-like data only).
 */
import type { WireError } from "@feldspur/core/errors";
import type {
  ExportFileProgress,
  ExportStep,
  ImageRef,
  MontagePosition,
  MontagePreview,
  SessionTranscriptEntryOrigin,
  SessionTranscriptKind,
} from "@feldspur/media";
import type { OriginalsCheck } from "./originals.ts";

/** A finished export. */
export interface ExportOutcome {
  /** The session's folder inside the chosen folder. */
  dir: string;
  /** Written files as full paths. */
  files: string[];
  /** Length of the montage. */
  durationMs: number;
}

/** Export cancelled: it does not count as exported; finished video segments stay in the cache. */
interface ExportCancelled {
  cancelled: true;
}

/**
 * The originals check (first step of the export) found something; nothing has been written yet. `parentDir` is the
 * chosen folder: “Trotzdem ausgeben” (export anyway) goes there with `dir = parentDir` without asking again.
 */
interface ExportNeedsDecision {
  originals: OriginalsCheck;
  parentDir: string;
}

/** What `exportSession` replies: finished, cancelled or stopped by the originals check. */
export type ExportRunResult = ExportOutcome | ExportCancelled | ExportNeedsDecision;

/** How the export of one session ended in “Alle Einsätze ausgeben…” (export all sessions). */
const PROJECT_EXPORT_OUTCOMES = {
  /** Newly exported. */
  written: true,
  /** Already in the folder in its current state; nothing was written. */
  unchanged: true,
  /** Nothing to export: no source has a time of day. */
  empty: true,
  /** The originals check found something; the person decides (`originalsCheckCounts`, `blocking`). */
  held: true,
  /** An error stopped it (`error`). */
  failed: true,
  /** Cancelled while it ran. */
  cancelled: true,
  /** Not started any more after a cancel. */
  pending: true,
} as const satisfies Record<string, true>;

/** How the export of one session ended: a key of `PROJECT_EXPORT_OUTCOMES`. */
export type ProjectExportOutcome = keyof typeof PROJECT_EXPORT_OUTCOMES;

/** A session in the result of “Alle Einsätze ausgeben…” (export all sessions, issue #209). */
export interface ProjectExportSession {
  sessionId: string;
  title: string;
  /** Calendar day, "2026-09-14". */
  plainDateString: string;
  outcome: ProjectExportOutcome;
  /** Name of the subfolder if the session lies in the project folder. */
  folder?: string;
  /**
   * For “held”: what the originals check found, as numbers of originals; `blockingCount` are missing or unreadable,
   * `warningCount` changed or missing in a way that “Trotzdem ausgeben” (export anyway) may accept.
   */
  originalsCheckCounts?: { blockingCount: number; warningCount: number };
  /** For “failed”: the error; the UI shows it like any error. */
  error?: WireError;
  /**
   * For “held”: originals are missing without which it does not work; “Trotzdem ausgeben” (export anyway) does not help
   * then.
   */
  blocking?: boolean;
}

/**
 * Result of “Alle Einsätze ausgeben…” (export all sessions): the project folder and what became of each chosen session.
 */
export interface ProjectExportResult {
  /** The project folder. */
  dir: string;
  /** The chosen sessions, by date. */
  sessions: ProjectExportSession[];
  /**
   * Does every chosen session lie in the folder in its current state? Only then is there the shared LIESMICH (readme).
   */
  complete: boolean;
  /** Top-level files that were written (LIESMICH, metadata). */
  files: string[];
  cancelled: boolean;
}

/**
 * State of “Alle Einsätze ausgeben…” (export all sessions): which session is being exported right now
 * (`onProjectExportProgress`).
 */
export interface ProjectExportProgress {
  /** Position of the session among the chosen ones, from 0; at the end equal to `total`. */
  index: number;
  total: number;
  /** Session whose export starts now; null once the shared LIESMICH is due. */
  sessionId: string | null;
}

/**
 * Request for “Alle Einsätze ausgeben…” (export all sessions): the switches of the “Ausgeben” (export) step, plus
 * folder and deliberate exceptions.
 */
export type ProjectExportRequest = ExportChoices & {
  /** Into this project folder without a folder dialog (a further run after an incomplete one). */
  dir?: string;
  /** Sessions for which findings about the originals are skipped. */
  accept?: string[];
};

/**
 * All switches of the “Ausgeben” (export) step in one place. A new option only goes here (see AGENTS.md, “Neue
 * Ausgabe-Option”); the main process reads it in `getExportSettings` (`apps/desktop/src/main/export-settings.ts`).
 */
export interface ExportRequestOptions {
  /** Write the montage video; without it, only the session transcript and companion log. */
  video: boolean;
  /** Additionally an edit list for DaVinci Resolve. */
  resolve: boolean;
  /** Mix the audio of all running devices; false = only the main source. */
  mixAudio: boolean;
  /** Montage in real time; false = cut by episodes (only if the session forms episodes). */
  realtime: boolean;
  /** One audio track of its own per device in the montage video. */
  deviceTracks: boolean;
  /** Viewer (.html) next to the montage video. */
  viewer: boolean;
  /** LIESMICH.html with the table for the methods section. */
  readme: boolean;
  /** Change log of this session (…_Aenderungsprotokoll.csv). */
  changeLog: boolean;
  /** Checksum list of all files (manifest-sha256.txt). */
  manifest: boolean;
  /** Metadata as RO-Crate (ro-crate-metadata.json, issue #206). If not given, off. */
  roCrate: boolean;
  /** Copies of the originals under Originale/ (issue #208). If not given, off. */
  originals: boolean;
  /** Frame height of the montage video in pixels (360, 540, 720, 1080); if missing, the project's applies. */
  videoHeight: number;
  /** Frames per second in the montage video (10, 15, 25, 30); if not given, the project's applies. */
  videoFps: number;
  /** Into the folder of the last export without a folder dialog. */
  reuseDir?: boolean;
  /** Into this folder without a folder dialog (e.g. after “Trotzdem ausgeben”, export anyway). */
  dir?: string;
  /** Skip findings of the check; missing required files still stop the export. */
  acceptOriginals?: boolean;
}

/**
 * What an export contains, as main process, export state and fingerprint see it. Only `video` is required; missing
 * switches count as on, except the edit list (`resolve`). A new option goes into `ExportRequestOptions` and thereby
 * applies everywhere.
 */
export type ExportChoices = Pick<ExportRequestOptions, "video"> &
  Partial<Omit<ExportRequestOptions, "video" | "reuseDir" | "dir" | "acceptOriginals">>;

/** Request from the UI: the selection including target folder and handling of the check. */
export type ExportRequest = ExportChoices & Pick<ExportRequestOptions, "reuseDir" | "dir" | "acceptOriginals">;

export type { ExportStatus, ExportStep } from "@feldspur/media";

/** Progress of the running export (`onExportProgress`). */
export interface ExportProgress {
  sessionId: string;
  /** The running work step; the UI writes its name. What `done` and `total` count depends on it (`EXPORT_STEPS`). */
  step: ExportStep;
  done: number;
  total: number;
  /**
   * Files of this export with their state (issue #199); missing while checking is still going on and nothing has been
   * written.
   */
  files?: ExportFileProgress[];
  /** Only in the step `montageVideo`: segment and time of day of the field day where the montage currently is. */
  montage?: MontagePosition;
}

export type { ExportFileProgress } from "@feldspur/media";

/** The montage for playing from the originals, and where a line of the session transcript comes from. */
export type {
  SessionTranscriptEntryOrigin,
  MontagePreview,
  MontagePreviewMedia,
  MontagePreviewShot,
} from "@feldspur/media";

/**
 * What the room “Vorschau” (preview) shows of a session (issue #131): the viewer in its app version and the montage for
 * playing from the originals. Built by `getSessionPreview` (`apps/desktop/src/main/session-preview.ts`), shown in a frame
 * of its own (`apps/desktop/src/renderer/rooms/preview/`).
 */
export interface SessionPreview {
  /** Checksum over everything else in this answer; equal key: nothing to reload in the embedded viewer. */
  contentKey: string;
  /** Content of `<body>` of the viewer in its app version, data included. Fonts and look come from the app. */
  bodyHtml: string;
  /** Playlist of the montage: shots with their videos and audio sources. */
  montagePreview: MontagePreview;
  /** Pictures in the order of the `data-img` numbers; `isPDF`: FFmpeg cannot read it, pdf.js draws it. */
  imageRefs: SessionPreviewImageRef[];
  /** Origin per line of the session transcript (index like `data-i`); `null`: nothing to edit. */
  sessionTranscriptEntryOrigins: (SessionTranscriptEntryOrigin | null)[];
  /** Audio track per source, for solo and mute at the device tracks; sources without a track of their own are missing. */
  audioTrackIndexBySourceId: Record<string, number>;
}

/** A picture the embedded viewer needs: a photo or a frame on a scan page. */
export interface SessionPreviewImageRef extends ImageRef {
  /** Page of a PDF scan: FFmpeg cannot read it, pdf.js draws it. */
  isPDF: boolean;
}

/** A preview line, in parts, so it can be coloured as in the .docx. */
export interface SessionTranscriptPreviewEntry {
  kind: SessionTranscriptKind;
  /** Time mark („Zeitmarke“) of the line in the montage, „#00:12:04-0#“. */
  timestamp: string;
  plainTimeString: string;
  head: string;
  body: string;
}

/**
 * Preview of the session transcript in the “Ausgeben” (export) step (`getSessionTranscriptPreview`), without anything
 * being written.
 */
export interface SessionTranscriptPreview {
  /** Common name prefix of all files of the export, also the name of the output folder. */
  fileNamePrefix: string;
  /** Length of the montage. */
  durationMs: number;
  /** Number of episodes and of the short cards for skipped gaps; both 0 without episodes. */
  episodeCount: number;
  cardCount: number;
  /**
   * Estimated size of the montage video in bytes; `deviceTracks` is added with “Tonspur je Gerät” (audio track per
   * device).
   */
  videoBytes: { video: number; deviceTracks: number };
  /** Size of all originals of the session in bytes (switch “Originale”, issue #208). */
  originalsBytes: number;
  /** Every line as plain text, as MAXQDA reads it; also used for the comparison with the last export. */
  lines: string[];
  entries: SessionTranscriptPreviewEntry[];
  /** “Kontext” section before the first time mark (issue #108); empty = none. */
  context: { key: string; head: string; details: string; body: string }[];
}
