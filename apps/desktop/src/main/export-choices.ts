/**
 * What the exporter of the main process passes around internally: the choices of one export, how it ended, and what the
 * former step “Ausgeben” showed. The interface to the UI no longer knows these types; they stay until the export reads
 * the project's defaults (`ExportDefaults`) and reports as a run (`OutputRun`), and go with that.
 */
import type { SessionTranscriptKind } from "@feldspur/media";
import type { ExportFileProgress, OriginalsCheck } from "../shared/api.ts";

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
  /** The files of the export with their state at the cancel; empty if nothing had been written yet. */
  exportFiles: ExportFileProgress[];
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

/**
 * Receipt card after an export (issue #192): the session in a few counted facts, counted from the current state.
 * Applies to the current state, so only while the export is current.
 */
export interface ExportCard {
  title: string;
  /** Calendar day, "2026-09-14". */
  plainDateString: string;
  place: string;
  /** First and last time of day of the montage, "10:15"; null if nothing lies on the timeline. */
  startPlainTimeString: string | null;
  endPlainTimeString: string | null;
  /** Files of the session and the devices they come from (without the diary). */
  sourceCount: number;
  deviceCount: number;
  /** Lines of the session transcript (chronology). */
  lineCount: number;
  montageId: string;
}
