/**
 * The originals behind the sources: checking them (existence, size, SHA-256), searching a folder for missing ones, the
 * page “Originaldateien” (original files) of the whole project, and the run of a check or search.
 *
 * Part of the interface between UI and main process; overview in `apps/desktop/src/shared/api.ts`. Everything here must
 * be transferable via IPC (JSON-like data only).
 */
import type { FileCheck, FileState, Mismatch } from "@feldspur/media";

/** Result of a full check of the originals (existence, size, SHA-256). */
export interface OriginalsCheck {
  checks: FileCheck[];
  /** Source ids without which the export does not work (missing, unreadable). */
  blocking: string[];
  /** Source ids with findings that do not prevent the export (changed, missing but not needed). */
  warnings: string[];
}

/** Result of searching a folder for missing originals. */
export interface OriginalsSearch {
  relinked: { label: string; path: string }[];
  /** Files with the same name that do not match. */
  rejected: { label: string; path: string; reason: Mismatch }[];
  /** Short labels of the sources that are still missing. */
  stillMissing: string[];
  /** How many files the search looked at. */
  scannedCount: number;
  truncated: boolean;
}

/** A source whose original is not at its place or changed, as the page “Originaldateien” lists it. */
export interface OriginalAtRisk {
  sourceId: string;
  sessionId: string;
  label: string;
  fileName: string;
  /** `missing` also covers files Feldspur may not read: either way it does not get at them. */
  state: Extract<FileState, "missing" | "changed">;
  /** Why, as far as known; the quick check only knows a different size, the full one also the checksum. */
  mismatch: Mismatch | null;
}

/** A folder in which originals of the project lie, with how they stand. */
export interface OriginalsFolder {
  /** The folder's path as stored at collecting (or at the last relinking). */
  dir: string;
  /** Ids of the sessions whose files lie here, in the order of the sessions. */
  sessionIds: string[];
  /** Files in the folder. */
  fileCount: number;
  /** Of them, not found or not readable. */
  missingCount: number;
  /** Of them, there but no longer the file from collecting. */
  changedCount: number;
  /** Of them, there with the right size, but not yet compared by checksum in this run of the app. */
  uncheckedCount: number;
}

/** The originals of the whole project, for the page “Originaldateien” in “Projekt und Datensatz”. */
export interface ProjectOriginals {
  /** All sources of the project. */
  total: number;
  /** The folders, sorted by path. */
  folders: OriginalsFolder[];
  /** Every source whose original is missing, unreadable or has changed, in the order of sessions and labels. */
  atRisk: OriginalAtRisk[];
  /** When every original was last read in full in this run of the app (ISO time); `null`: not yet. */
  checkedAt: string | null;
}

export type { FolderCheck, Mismatch } from "@feldspur/media";

/** Progress of “Ordner prüfen…” (check folder) in bytes (`onFolderCheckProgress`, issue #208). */
export interface FolderCheckProgress {
  done: number;
  total: number;
}

/**
 * A check or search of originals that runs. The main process holds it and says it in full whenever it changes
 * (`onFileCheckRun`, `getFileCheckRun`); at most one runs at a time.
 */
export interface FileCheckRun {
  /** The session whose originals are meant; `null` for the whole project (page “Originaldateien”). */
  sessionId: string | null;
  /** What runs: `check` reads every original again, `search` looks in a chosen folder for those not at their place. */
  task: FileCheckProgress["phase"];
  /** The last progress; `null` until the first report. */
  progress: FileCheckProgress | null;
  /** “Abbrechen” was asked for; it is over once reading has stopped. */
  cancelling: boolean;
}

/** What a check or search of the originals is doing right now (`FileCheckProgress.phase`). */
const FILE_CHECK_PHASES = {
  /** Reading files in full and comparing their checksums. */
  checking: true,
  /** Looking through a chosen folder for candidates; a search then reads them (`checking`). */
  searching: true,
} as const satisfies Record<string, true>;

/** A key of `FILE_CHECK_PHASES`. */
export type FileCheckPhase = keyof typeof FILE_CHECK_PHASES;

/** How far a check or search of the originals has come (`FileCheckRun.progress`). */
export interface FileCheckProgress {
  /** A check only reads (`checking`); a search first looks through the folder (`showSearch`), then reads. */
  phase: FileCheckPhase;
  done: number;
  /** 0 = unknown (when searching a folder). */
  total: number;
  fileName: string;
}
