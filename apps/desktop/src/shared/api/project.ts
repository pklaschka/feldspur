/**
 * Project and overview: the open project, recently opened ones, backups, “Feldspur zitieren” (cite Feldspur), details
 * for a new or changed session and the overview cards.
 *
 * Part of the interface between UI and main process; overview in `apps/desktop/src/shared/api.ts`. Everything here must
 * be transferable via IPC (JSON-like data only).
 */
import type { WireError } from "@feldspur/core/errors";
import type { BackupInfo, ChangeStep, DatasetInfo, FieldSession, SourceKind } from "@feldspur/core";
import type { MethodsSessionSummary } from "@feldspur/media";

/** Backups of the open project (“Sicherungen” dialog). */
export interface BackupOverview {
  /** Folder next to the project file. */
  dir: string;
  /** Neueste zuerst. */
  backups: ListedBackup[];
  /** So viele automatische Sicherungen bleiben liegen. */
  keepAutomatic: number;
  lastAutomaticAt: string | null;
  /** Error of the last automatic backup if it failed; the UI shows it like any error. */
  lastError: WireError | null;
}

/** A backup in the list of “Sicherungen”, with what it holds that the backup before it does not. */
export interface ListedBackup extends BackupInfo {
  /** The column “Letzte Änderungen in diesem Stand”, from the change log of the open project. */
  latestChanges: BackupLatestChanges;
  /** Where a copy of it goes unless another place is chosen: next to the project, named after the backup's time. */
  copyPath: string;
}

/** Which backup to open as a copy, and where the copy goes (`openBackupCopy`). */
export interface BackupCopyRequest {
  backupPath: string;
  copyPath: string;
}

/**
 * The newest changes a backup holds, read from the change log of the open project by time (`getBackupLatestChanges`
 * in `apps/desktop/src/main/changelog.ts`), not from the backup file.
 */
export interface BackupLatestChanges {
  /**
   * Steps between the backup listed before it (the next older one) and this one; null for the oldest listed backup,
   * because the one before it may have been tidied away.
   */
  stepCount: number | null;
  /**
   * The newest step the backup holds, with its changes, so the UI can name it (`formatStepLabel`); null if the change
   * log has no step before the backup.
   */
  newestStep: ChangeStep | null;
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
  /** Where work stopped in it, for “zuletzt: …” and for reopening it there; null before the first place is known. */
  lastPlace: LastPlace | null;
}

/**
 * A place inside the open project as the UI reports it (`rememberPlace`): the overview, a part of “Projekt und
 * Datensatz” (`part`, such as `log`) or a room of a session (`room`, such as `timeline`), in a room that works on one
 * file at a time also that file (`sourceId`, the `?source=` of the transcription room). Part and room are the UI's
 * ids; the main process keeps them as they come.
 */
export type PlaceInProject =
  | { kind: "overview" }
  | { kind: "project"; part: string }
  | { kind: "session"; sessionId: string; room: string; sourceId?: string };

/**
 * The place last open in a project, as the start page names it without opening the project: a session's place also
 * carries the session's name and day, and the short label of its file (“V-02”) if it names one, all taken from the
 * project by the main process. `sourceLabel` is missing without a file and in entries kept by older versions.
 */
export type LastPlace =
  | Exclude<PlaceInProject, { kind: "session" }>
  | (Extract<PlaceInProject, { kind: "session" }> & {
      sessionTitle: string;
      sessionPlainDateString: string;
      sourceLabel?: string;
    });

/** One session of the open project, as the bar, the header and the dialogs about a session show it. */
export type ProjectSession = FieldSession;

/** The open project: the file and its sessions (`FieldSession`), from which the UI builds the tabs. */
export interface ProjectInfo {
  path: string;
  name: string;
  sessions: FieldSession[];
}

/**
 * Reply to deleting a session: the project without it, and the values the message about the step names (the UI writes
 * the sentence, “Einsatz „Sommerfest“ gelöscht. Er hatte noch kein Material.”).
 */
export interface SessionDeletion {
  project: ProjectInfo;
  /** Name of the deleted session. */
  deletedSessionTitle: string;
  /** How many sources (files) the deleted session had; 0 when it had no material yet. */
  deletedSessionSourceCount: number;
}

/** Details for a new session. */
export interface NewSessionInput {
  title: string;
  /** Calendar day, "2026-09-14", set by hand; `null`: the date follows the material (`isDateFollowingMaterial`). */
  plainDateString: string | null;
  place: string;
}

/** Change session details; only fields that are set are taken over. */
export interface SessionPatch {
  title?: string;
  /**
   * New calendar day, "2026-09-14", set by hand: the date no longer follows the material. Every time typed by hand in
   * the session moves along by whole days.
   */
  plainDateString?: string;
  /**
   * The date follows the material again, as before it was set by hand: sent only when “Änderungen verwerfen” restores
   * a session whose date followed the material when “Einsatzdaten” was opened. There is no other way back.
   */
  isDateFollowingMaterial?: true;
  place?: string;
  timeZone?: string;
  diaryLookbackMinutes?: number;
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
  /** Release date of this version, "2026-09-14" (from CITATION.cff at build time). */
  releasePlainDateString: string;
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
}

/**
 * What the operating system's own menu items can do by themselves (Electron calls these roles); the UI only names
 * them, the main process accepts no others. The keys are Electron's role names.
 */
export const MENU_ROLES = {
  /** The app's name, version and copyright in the system's window. */
  about: true,
  /** Hides the app's windows (macOS). */
  hide: true,
  /** Hides the windows of all other apps (macOS). */
  hideOthers: true,
  /** Shows all hidden windows again (macOS). */
  unhide: true,
  /** Quits the app. */
  quit: true,
  /** Cuts the selection in a text field. */
  cut: true,
  /** Copies the selection. */
  copy: true,
  /** Pastes into a text field. */
  paste: true,
  /** Selects everything in a text field or on the page. */
  selectAll: true,
  /** Zooms the window in. */
  zoomIn: true,
  /** Zooms the window out. */
  zoomOut: true,
  /**
   * Back to zoom level 0. Carried out by the main process without a key: Electron's role brings Ctrl+0, which opens the
   * overview.
   */
  resetZoom: true,
  /** Full screen on and off. */
  togglefullscreen: true,
  /** Minimizes the window. */
  minimize: true,
  /** Closes the window. */
  close: true,
} as const satisfies Record<string, true>;

/** Something the system's own menu item does: the keys of `MENU_ROLES`. */
export type MenuRole = keyof typeof MENU_ROLES;

/** Which menu of the menu bar this is, for macOS (Electron's role for a submenu); it adds what belongs there. */
export const SUBMENU_ROLES = {
  /** The app's own menu in front, named after the app (macOS). */
  appMenu: true,
  /** “Bearbeiten” (edit). */
  editMenu: true,
  /** “Fenster” (window): macOS adds the list of windows. */
  windowMenu: true,
  /** “Hilfe” (help): macOS adds the search through the menus. */
  help: true,
} as const satisfies Record<string, true>;

/** Which menu of the menu bar this is: the keys of `SUBMENU_ROLES`. */
export type SubmenuRole = keyof typeof SUBMENU_ROLES;

/** What “Rückgängig” and “Wiederholen” from the menu do in a focused text field: act on its typing. */
export const TEXT_EDITS = {
  /** Takes back the last typing. */
  undo: true,
  /** Restores typing that was taken back. */
  redo: true,
} as const satisfies Record<string, true>;

/** An action on the typing of a text field: the keys of `TEXT_EDITS`. */
export type TextEdit = keyof typeof TEXT_EDITS;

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
  role?: SubmenuRole;
  entries: MenuEntry[];
}

/** A researcher of the project as the part “Forschende” lists them. */
export interface ResearcherView {
  id: string;
  name: string;
  /** Short label such as “TB”; the initials of the name unless one was entered. */
  short: string;
  /** ORCID iD in four blocks; empty if none is entered. */
  orcid: string;
  /** Role or remark in the person's own words (“nur am 10.09. dabei”). */
  note: string;
  /** Whether the dataset names this person among its “Urheber*innen” (entered there, or by default). */
  creator: boolean;
  /** Ids of the sessions at which the researcher was present (= „Dabei waren“ in the session's details). */
  presentSessionIds: string[];
  /**
   * The devices the researcher carried. A device exists once per session; those with the same name and kind are one
   * entry here, with the titles of the sessions in their order.
   */
  devices: { label: string; kind: SourceKind; sessions: string[] }[];
}

/** What is entered for a researcher; only the name is required. */
export type ResearcherInput = Pick<ResearcherView, "name" | "short" | "orcid" | "note">;
