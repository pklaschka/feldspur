/**
 * What the exporter of the main process passes around internally: the choices of one export, how it ended, and what the
 * former step “Ausgeben” showed. The interface to the UI no longer knows these types; they stay until the export reads
 * the project's defaults (`ExportDefaults`) and reports as a run (`OutputRun`), and go with that.
 */
import type { ExportSettings } from "@feldspur/core";
import type { SessionTranscriptKind } from "@feldspur/media";
import type { ExportFileProgress, OriginalsCheck } from "../shared/api.ts";

/** A finished export. */
interface ExportOutcome {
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
 * What an export contains, as main process, export state and fingerprint see it. Only `video` is required; missing
 * switches count as on, except the edit list (`resolve`), and a missing format is the project's.
 */
export type ExportChoices = Pick<ExportSettings, "video"> & Partial<ExportSettings>;

/** A preview line, in parts, so it can be coloured as in the .docx. */
interface SessionTranscriptPreviewEntry {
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
