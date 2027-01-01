/**
 * What an export is asked to do and what it answers (`exportSession`, `export.ts`).
 */
import type { DatasetInfo, Id, ReusableFileKeys, MontageMode, Person, Source } from "@feldspur/core";
import type { FileChoiceSettings } from "./export-settings.ts";
import type { ExportStep } from "./export-steps.ts";
import type { FileState } from "../import/index.ts";
import type { MontagePosition, OverlayRenderer } from "../montage/index.ts";
import type { ExportFileProgress } from "./export-files.shared.ts";
import type { ExportFolderState } from "./export-folder-state.ts";
import type { AudioMixSetting, MontageFormat } from "../montage/index.shared.ts";
import type { ImageRef, SessionTranscript } from "../session-transcript/index.shared.ts";

/** What an export contains and whom it tells how far it is. */
export interface ExportOptions {
  /** Without video it is fast; useful for checking the session transcript. */
  video?: boolean;
  /** Draws time of day, bars and card texts into the video (in the app via the UI). */
  overlay?: OverlayRenderer;
  /** Progress of the running step; what `done` and `total` count depends on the step (`EXPORT_STEPS`). */
  onProgress?: (step: ExportStep, done: number, total: number) => void;
  /**
   * Files of this export with their state (issue #199), in the order they are created; the whole list on every change.
   * The copies of the originals appear as one entry `Originale/`.
   */
  onFiles?: (files: ExportFileProgress[]) => void;
  /** Position of the running montage (segment, time of day of the field day). */
  onMontagePosition?: (at: MontagePosition) => void;
  /** All checks are done; the first change in the target folder is about to be made. */
  onWriting?: () => void;
  /**
   * This session's last export in the same folder (#227), finished or not. Its files are the ones this export may
   * replace. Whatever of them is not created this time (such as the montage video or the checksum list if they are
   * deselected) is removed before writing, so the folder does not mix two versions. Without it the folder has to tell
   * which files Feldspur wrote (`getOwnFileNames`, `export-ownership.ts`). All other files in the folder stay untouched,
   * also those with a name of this export: then the export refuses (`media/export.foreignFileInFolder`). It
   * refuses as well before it replaces or removes one of its files that someone changed since, as far as the stamps
   * here and the checksum list in the folder tell (`media/export.changedFileInFolder`).
   */
  previousExport?: ExportFolderState;
  /** Write every file, also those that could be kept in the folder. */
  rewriteAll?: boolean;
  /** The originals as the check before the export found them, for the companion log. */
  originalStates?: ReadonlyMap<Id, FileState>;
  /** What this computer learned about the estimated size of the montage video, for the space check; default: 1. */
  montageSizeFactor?: number;
  /** People entered as present in the field at the session, for LIESMICH and metadata. */
  presentPersons?: readonly Person[];
  /**
   * What is in the folder now, from this and the last export: before the first change, after clearing away what does
   * not belong to this export, and whenever a file is complete. That way the project file knows the state of an export
   * that ends early, also after a crash.
   */
  onFolderStateChange?: (exportFolderState: ExportFolderState) => void;
  /**
   * Additionally an edit list for DaVinci Resolve (FCPXML); it refers to the originals where they are on this computer.
   */
  resolve?: boolean;
  /** Cache for finished video segments (one folder of its own per session). */
  cacheFolder?: string;
  /**
   * The session as it is exported, if the caller has built it already (`createSessionTranscript`); `montageMode` and
   * `episodes` then no longer matter.
   */
  sessionTranscript?: SessionTranscript;
  /** Everything in real time (default) or episodes with short cards in between. */
  montageMode?: MontageMode;
  /** Name episodes in real time too (see SessionTranscriptOptions.episodes). */
  episodes?: boolean;
  /** Audio of all running devices on top of each other (default) or only the main source. */
  audioMixSetting?: AudioMixSetting;
  /** After the mix, one audio track of its own per device in the montage video (from two devices with audio). */
  deviceTracks?: boolean;
  /** Resolution and frame rate of the montage video (issue #250); also applies to edit list and viewer. */
  format?: MontageFormat;
  /**
   * Viewer (.html) next to the montage video: session transcript in sync with the video in the browser (only with
   * video).
   */
  viewer?: boolean;
  /**
   * LIESMICH.html into the folder: what it contains, how to cite, table for the methods section (issues #130, #149).
   */
  readme?: boolean;
  /** Line about the software (version, DOI) for the LIESMICH; the app provides it. */
  software?: string;
  /**
   * This session's change log as a finished CSV (issue #204); the app provides it because areas and fields are made
   * readable there. Without a value the file is omitted.
   */
  changeLog?: string;
  /** Checksum list of all files of the export as the last file (issue #204). */
  manifest?: boolean;
  /** Metadata as RO-Crate (`ro-crate-metadata.json`, issue #206), after the LIESMICH. */
  roCrate?: boolean;
  /** Dataset details, already merged from project and session (`mergeDataset`); for LIESMICH and metadata. */
  dataset?: DatasetInfo;
  /**
   * Copies of the originals to `Originale/<device>/` (issue #208), each checked against its checksum. The space is
   * checked before; if it is not enough, the export aborts before writing anything.
   */
  originals?: boolean;
  /**
   * With the originals also a copy of the project file into the folder; default: yes. The project folder (issue #209)
   * switches it off per session and puts a single copy for all sessions next to them.
   */
  projectFile?: boolean;
  /** Feldspur with version and address for the metadata; the app provides it. */
  softwareRef?: { version: string; url: string };
  /** Time of the export (ISO 8601) for the metadata; default: now. */
  exportedAt?: string;
  /**
   * Provide images ffmpeg cannot read (PDF pages) as JPEG. In the app the UI draws them with pdf.js; without this help
   * such cut-outs are missing.
   */
  renderImage?: (source: Source, ref: ImageRef) => Promise<Buffer | null>;
  /**
   * Cancel: exportSession then throws an AbortError (running ffmpeg processes are terminated).
   * Finished video segments stay in cacheFolder; individual files may be missing in the session's export folder.
   */
  abortSignal?: AbortSignal;
}

export interface ExportResult {
  folder: string;
  /** Names of the written files, relative to `folder`, in the order of writing. */
  files: string[];
  /** Length of the montage in ms (also without montage video). */
  durationMs: number;
  /** Montage ID of the exported state, all three blocks. */
  montageId: string;
  /** For the next export, as in `ExportFolderState`. */
  reusableFileKeys: ReusableFileKeys;
  fileStamps: Record<string, string>;
  /**
   * How long rendering the montage video took; null if there is none, it was kept in the folder, or a part of it came
   * from the cache. Only a whole one teaches the estimate how long this computer takes.
   */
  montageRenderDurationMs: number | null;
}

/** Which files these options ask for; without a word about it the montage video is included, the others are not. */
export function getFileChoiceSettings(options: ExportOptions): FileChoiceSettings {
  return {
    video: options.video !== false,
    viewer: options.viewer === true,
    resolve: options.resolve === true,
    originals: options.originals === true,
    changeLog: options.changeLog !== undefined,
    readme: options.readme === true,
    roCrate: options.roCrate === true,
    manifest: options.manifest === true,
  };
}
