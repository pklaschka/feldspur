/**
 * Project and overview: the open project, recently opened ones, backups, “Feldspur zitieren” (cite Feldspur), details
 * for a new or changed session and the overview cards.
 *
 * Part of the interface between UI and main process; overview in `apps/desktop/src/shared/api.ts`. Everything here must
 * be transferable via IPC (JSON-like data only).
 */
import type { WireError } from "@feldspur/core/errors";
import type { BackupInfo, DatasetInfo, FieldSession } from "@feldspur/core";
import type { MethodsSessionSummary } from "@feldspur/media";

/** Backups of the open project (“Sicherungen” dialog). */
export interface BackupOverview {
  /** Folder next to the project file. */
  dir: string;
  /** Neueste zuerst. */
  backups: BackupInfo[];
  /** So viele automatische Sicherungen bleiben liegen. */
  keepAutomatic: number;
  lastAutomaticAt: string | null;
  /** Error of the last automatic backup if it failed; the UI shows it like any error. */
  lastError: WireError | null;
}

/** An entry of the “Zuletzt geöffnet” (recent) list on the start page (`apps/desktop/src/main/recent.ts`). */
export interface RecentProject {
  path: string;
  name: string;
  /** ISO timestamp of the last open. */
  openedAt: string;
  /** Folder of the project file for display, home folder as “~” (see `apps/desktop/src/shared/folder.ts`). */
  folder: string;
  /** File no longer there (moved, deleted, drive missing). */
  missing: boolean;
}

/** The open project: the file and its sessions (`FieldSession`), from which the UI builds the tabs. */
export interface ProjectInfo {
  path: string;
  name: string;
  sessions: FieldSession[];
}

/** Details for a new session. */
export interface NewSessionInput {
  title: string;
  /** Kalendertag, „2026-09-14“. */
  date: string;
  place: string;
}

/** Change session details; only fields that are set are taken over. */
export interface SessionPatch {
  title?: string;
  date?: string;
  place?: string;
  timeZone?: string;
  diaryLookbackMin?: number;
  /** Form episodes (only on request). */
  episodes?: boolean;
  /** Extra fields for the source citation, e.g. { DOI: "10.…" }. Replaces all previous ones. */
  extra?: Record<string, string>;
  /** Dataset details for this session only (issue #206); empty fields count as in the project. Replaces all. */
  dataset?: DatasetInfo;
}

/** Details for “Feldspur zitieren” (cite Feldspur, issue #163). */
export interface CitationInfo {
  /** Running version of the app. */
  version: string;
  /** Release date of this version, `YYYY-MM-DD` (from CITATION.cff at build time). */
  released: string;
  /** DOI of this version already looked up. */
  versionDoi: { doi: string; url: string; checkedAt: string } | null;
}

/** Result of the Zenodo lookup: found, version not (yet) there, no network, cancelled. */
export type CitationLookup =
  | { state: "found"; versionDoi: { doi: string; url: string; checkedAt: string } }
  | { state: "missing" }
  | { state: "offline" }
  | { state: "cancelled" };

/**
 * Receipt card after an export (issue #192): the session in a few counted facts, counted from the current state.
 * Applies to the current state, so only while the export is current.
 */
export interface ExportCard {
  title: string;
  /** Kalendertag, "2026-09-14". */
  date: string;
  place: string;
  /** First and last time of day of the montage, "10:15"; null if nothing lies on the timeline. */
  from: string | null;
  to: string | null;
  /** Files of the session and the devices they come from (without the diary). */
  sources: number;
  devices: number;
  /** Lines of the session transcript (chronology). */
  lines: number;
  montageId: string;
}

/** A session in the overview (issue #203): its key figures, plus the facts also shown on its tabs. */
export interface OverviewSession extends MethodsSessionSummary {
  place: string;
}

/** Project overview (issue #203): all sessions with their key figures and the details about the software. */
export interface ProjectOverview {
  sessions: OverviewSession[];
  citation: CitationInfo;
  /** Dataset details for the whole project (issue #206). */
  dataset: DatasetInfo;
  /** Researchers at the devices of all sessions: in the overview, the suggestions for “Urheber*innen” (creators). */
  researchers: string[];
}

/**
 * What the operating system's own menu items can do by themselves (Electron calls these roles); the UI only names
 * them. `resetZoom` is carried out by the main process without a key, because its customary key opens the overview.
 */
export type MenuRole =
  | "about"
  | "hide"
  | "hideOthers"
  | "unhide"
  | "quit"
  | "cut"
  | "copy"
  | "paste"
  | "selectAll"
  | "zoomIn"
  | "zoomOut"
  | "resetZoom"
  | "togglefullscreen"
  | "minimize"
  | "close";

/** One entry of the application menu: a command of the UI, something the system does itself, or a line. */
export type MenuEntry =
  | {
      kind: "command";
      /** Id of the command (`<scope>.<name>`); the main process reports it back when the entry is chosen. */
      id: string;
      label: string;
      /** Key as Electron writes it (`CmdOrCtrl+Shift+Z`); shown in the menu. */
      accelerator?: string;
      enabled: boolean;
    }
  | { kind: "role"; role: MenuRole; label: string }
  | { kind: "separator" };

/** One menu of the menu bar with its entries, texts already in the UI language. */
export interface AppMenu {
  label: string;
  /** Tells macOS which menu this is, so the system adds what belongs there (window list, search in the help menu). */
  role?: "appMenu" | "editMenu" | "windowMenu" | "help";
  entries: MenuEntry[];
}
