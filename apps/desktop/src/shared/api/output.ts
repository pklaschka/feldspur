/**
 * Rooms “Vorschau” (preview) and “Ausgabe” (output): requests and result of an export (session and project), its
 * progress and the montage preview.
 *
 * Part of the interface between UI and main process; overview in `apps/desktop/src/shared/api.ts`. Everything here must
 * be transferable via IPC (JSON-like data only).
 */
import type { WireError } from "@feldspur/core/errors";
import type {
  EntryOrigin,
  ExportFileProgress,
  ImageRef,
  MontagePosition,
  MontagePreview,
  SessionTranscriptKind,
} from "@feldspur/media";
import type { OriginalsCheck } from "./material.ts";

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
 * The originals check (first step of the export) found something; nothing has been written yet. parent is the chosen
 * folder: “Trotzdem ausgeben” (export anyway) goes there with dir = parent without asking again.
 */
interface ExportNeedsDecision {
  originals: OriginalsCheck;
  parent: string;
}

/** What `exportSession` replies: finished, cancelled or stopped by the originals check. */
export type ExportRunResult = ExportOutcome | ExportCancelled | ExportNeedsDecision;

/** A session in the result of “Alle Einsätze ausgeben…” (export all sessions, issue #209). */
export interface ProjectExportSession {
  sessionId: string;
  title: string;
  /** Calendar day as a plain date string, "2026-09-14". */
  date: string;
  /**
   * “written” = newly exported, “unchanged” = already in the folder in its current state, “empty” = nothing to export
   * (no source with a time of day), “held” = the originals check found something, “failed” = error, “cancelled” =
   * cancelled during it, “pending” = not started any more after a cancel.
   */
  outcome: "written" | "unchanged" | "empty" | "held" | "failed" | "cancelled" | "pending";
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
 * Ausgabe-Option”); the main process reads it in `exportSettings` (`apps/desktop/src/main/export-settings.ts`).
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

export type { ExportStatus } from "@feldspur/media";

/** First step of every export, after choosing the folder: check originals with a checksum (done/total in bytes). */
export const EXPORT_CHECK_STEP = "Originale prüfen";

/**
 * Second step of an export with montage video, only if volume levels are missing (done/total in sources). The `media`
 * package reports the same name again before the video if a level is still missing then
 * (`packages/media/src/export.ts`).
 */
export const EXPORT_LEVELS_STEP = "Lautstärke messen";

/** Progress of the running export (`onExportProgress`). */
export interface ExportProgress {
  sessionId: string;
  /** Name of the work step as displayed (e.g. `EXPORT_CHECK_STEP`). */
  step: string;
  done: number;
  total: number;
  /**
   * Files of this export with their state (issue #199); missing while checking is still going on and nothing has been
   * written.
   */
  files?: ExportFileProgress[];
  /** Only in the “Montagevideo” step: segment and time of day of the field day where the montage currently is. */
  montage?: MontagePosition;
}

export type { ExportFileProgress } from "@feldspur/media";

/** Session transcript without video, for the preview in the “Ausgeben” (export) step. */
export type { EntryOrigin, MontagePreview, PreviewMedia, PreviewShot } from "@feldspur/media";

/**
 * What the “Vorschau” (preview) step shows (issue #131): the viewer page in its app version and the montage's playlist
 * for playing from the originals. Built by `watchPreview` (`apps/desktop/src/main/export.ts`), shown by
 * `apps/desktop/src/renderer/Watch.tsx` in its own frame (`watch/frame.ts`).
 */
export interface WatchPreview {
  /** Look and content of the page (`ViewerParts` from `packages/media/src/viewer/html.ts`). */
  css: string;
  body: string;
  /** Playlist of the montage: shots with their videos and audio sources. */
  plan: MontagePreview;
  /** Images of the page in the order of their `data-img` numbers; `pdf`: page of a PDF scan. */
  images: (ImageRef & { pdf: boolean })[];
  /** Origin per line (index as `data-i`), null = nothing to edit. */
  origins: (EntryOrigin | null)[];
  /** Audio track per source (index as the page's device tracks); sources without a track of their own are missing. */
  tracks: Record<string, number>;
}

/** A preview line, in parts, so it can be coloured as in the .docx. */
export interface SessionTranscriptPreviewEntry {
  kind: SessionTranscriptKind;
  /** Zeitmarke, „#00:12:04-0#“. */
  stamp: string;
  plainTimeString: string;
  head: string;
  body: string;
}

/**
 * Preview of the session transcript in the “Ausgeben” (export) step (`previewExport`), without anything being written.
 */
export interface SessionTranscriptPreview {
  /** Common name prefix of all files of the export, also the name of the output folder. */
  base: string;
  /** Length of the montage. */
  durationMs: number;
  /** Number of episodes and of the short cards for skipped gaps; both 0 without episodes. */
  episodes: number;
  cards: number;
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
