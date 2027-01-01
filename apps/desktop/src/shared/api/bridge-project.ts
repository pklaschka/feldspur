/**
 * The parts of `FeldspurApi` (`bridge.ts`) for the project and for a session as a whole: open, create, back up, cite,
 * overview; fetch a session's view, undo and redo, change log.
 */
import type { WireError } from "@feldspur/core/errors";
import type { NativeTexts } from "../native-texts.ts";
import type { DatasetInfo } from "@feldspur/core";
import type { CalendarDay } from "@feldspur/media";
import type {
  BackupCopyRequest,
  PlaceInProject,
  BackupOverview,
  CitationInfo,
  CitationLookup,
  NewSessionInput,
  ProjectInfo,
  ProjectOverview,
  RecentProject,
  ResearcherInput,
  ResearcherView,
  SessionDeletion,
  SessionPatch,
} from "./project.ts";
import type { AppMenu, TextEdit } from "./menu.ts";
import type { ChangeLogRequest, ChangeLogStep, HistoryResult, SessionView } from "./session.ts";

/** Project: open, create, back up, cite, create and change sessions, overview. */
export interface ProjectApi {
  /**
   * Save dialog for a new project; null on cancel. Like every way to another project it first has saved what is typed
   * into the open one (`onWindowClosing`); null too when that fails and the person stays with it.
   */
  newProject(): Promise<ProjectInfo | null>;
  /** Open dialog; null on cancel, or when the person stays with the open project (`newProject`). */
  openProject(): Promise<ProjectInfo | null>;
  /** Recently opened projects, newest first. */
  getRecentProjects(): Promise<RecentProject[]>;
  /** Opens a project of that list; null when the person stays with the open one (`newProject`). */
  openRecent(path: string): Promise<ProjectInfo | null>;
  /** Remove an entry from “Zuletzt geöffnet” (recent; the file stays); returns the new list. */
  forgetRecent(path: string): Promise<RecentProject[]>;
  /**
   * Keeps the place just opened in the open project as where work stopped there (“zuletzt: …” on the start page, and
   * where the project opens next time). Returns the recent list with it.
   *
   * @param projectPath The project the place is in (`ProjectInfo.path`): a report that arrives after a switch of
   *   project names the previous one and is ignored, instead of setting the new project's place.
   */
  rememberPlace(projectPath: string, place: PlaceInProject): Promise<RecentProject[]>;
  /**
   * The error on opening a project from outside the UI (double click, “Open with”, the Dock) that the UI has not shown
   * yet, or null. Taking it clears it.
   */
  takePendingExternalOpenError(): Promise<WireError | null>;
  /** The researchers of the project with the devices they carried, in the order they were added. */
  getResearchers(): Promise<ResearcherView[]>;
  /** Adds a researcher; an undo step. Reply: all researchers. */
  addResearcher(input: ResearcherInput): Promise<ResearcherView[]>;
  /** Changes what is entered for a researcher; an undo step. Reply: all researchers. */
  updateResearcher(id: string, input: ResearcherInput): Promise<ResearcherView[]>;
  /** Removes a researcher; their devices stay and belong to nobody. An undo step. Reply: all researchers. */
  removeResearcher(id: string): Promise<ResearcherView[]>;
  /**
   * Notes that a researcher was present at a session (= „Forschende im Feld“ in the session's details), or takes that back.
   * An undo step. Reply: all researchers.
   */
  setResearcherPresent(researcherId: string, sessionId: string, present: boolean): Promise<ResearcherView[]>;
  /** Backups of the open project; null without a project. */
  getBackups(): Promise<BackupOverview | null>;
  /**
   * “Jetzt sichern” (back up now): writes a backup by hand into the backup folder, next to the automatic ones. Returns
   * the path of the written file.
   */
  createBackup(): Promise<string>;
  /**
   * “Speicherort ändern…” (change location) for the copy of a backup: the system's save dialog, starting at the
   * suggested path. Returns the chosen path, null on cancel.
   */
  chooseBackupCopyPath(suggestedPath: string): Promise<string | null>;
  /**
   * Open a backup as a new, independent project: check the file, copy it to `copyPath`, open the copy instead of the
   * open project. Without a request, the backup and the place of the copy are asked with the system's dialogs (null if
   * either is cancelled). A file already at `copyPath` is never overwritten, nor is the backup.
   */
  openBackupCopy(request?: BackupCopyRequest): Promise<ProjectInfo | null>;
  /** Show the backup folder in the file manager. */
  showBackupFolder(): Promise<void>;
  /**
   * Version, release date and remembered DOI of the version for “Feldspur zitieren” (cite Feldspur). Queries nothing on
   * the network.
   */
  getCitationInfo(): Promise<CitationInfo>;
  /** Look up the DOI of the running version on Zenodo (only on button press). */
  lookupCitationDoi(): Promise<CitationLookup>;
  cancelCitationLookup(): Promise<void>;
  /** Text to the clipboard. */
  copyText(text: string): Promise<void>;
  /** Table to the clipboard: as HTML (for Word and the like) and as text for everything else. */
  copyTable(html: string, text: string): Promise<void>;
  /** Open an address at doi.org or zenodo.org in the browser. */
  openCitationLink(url: string): Promise<void>;
  /**
   * Sets the application menu (the menu bar of the window, on the Mac of the screen). The UI builds it from its
   * commands in its language and sends it again whenever a command starts or stops applying.
   */
  setMenu(menus: AppMenu[]): Promise<void>;
  /** The texts of the operating system's own windows (file dialogs and more) in the UI's language. */
  setNativeTexts(texts: NativeTexts): Promise<void>;
  /**
   * The language the UI shows (“de”, “en”), kept for the next start: Chromium writes dates in native date fields in the
   * language it starts with (`main/window/ui-locale.ts`).
   */
  rememberUILocale(locale: string): Promise<void>;
  /**
   * The color the page has at its edges, as “#rrggbb”: the window behind the page takes it, so that nothing brighter
   * flashes while it is resized (`main/window/window-background-color.ts`).
   */
  setWindowBackgroundColor(hexColor: string): Promise<void>;
  /** A command was chosen in the application menu; `id` as sent with `setMenu`. Returns the unsubscribe function. */
  onMenuCommand(callback: (id: string) => void): () => void;
  /** Says that opening a project from outside the UI failed; the error itself comes from `takePendingExternalOpenError`. */
  onExternalOpenFailed(callback: () => void): () => void;
  /**
   * The window is about to close, or another project to open, and that waits until `saveTyped` has saved what is typed.
   * When it resolves to `false` (not everything could be saved), or takes longer than a few seconds, the main process
   * asks whether to go on anyway (`apps/desktop/src/main/window/window-closing.ts`). Returns the unsubscribe function.
   */
  onWindowClosing(saveTyped: () => Promise<boolean>): () => void;
  /** Takes back or restores typing in the focused text field, as the field's own undo does. */
  editText(action: TextEdit): Promise<void>;
  /** The currently open project, null without one; this is how the UI finds its state on load. */
  getCurrentProject(): Promise<ProjectInfo | null>;
  createSession(input: NewSessionInput): Promise<ProjectInfo>;
  updateSession(sessionId: string, patch: SessionPatch): Promise<{ sessionView: SessionView; project: ProjectInfo }>;
  /** Remove a session including sources, evidence, diary and transcript from the project (original files stay). */
  deleteSession(sessionId: string): Promise<SessionDeletion>;
  /**
   * Key figures of all sessions for the overview: what went in, what the export yields and whether it already exists
   * like that. Describes the state in the project.
   */
  getProjectOverview(): Promise<ProjectOverview>;
  /**
   * Save dataset details for the whole project (issue #206); an undo step. Empty fields are dropped. Reply: the saved
   * details.
   */
  setProjectDataset(dataset: DatasetInfo): Promise<DatasetInfo>;
  /** Save the field calendar of the chosen days as an SVG graphic (dialog); path or null on cancel. */
  saveFieldCalendar(days: CalendarDay[]): Promise<string | null>;
  /**
   * Show a file or folder in the file manager: only a path the main process named itself (the field calendar just
   * saved, a recent project, a backup, a folder of originals, `formerSessionExportFolder`), passed back as it came; any
   * other path is rejected. Fails if nothing is at the path any more.
   */
  showInFolder(path: string): Promise<void>;
  /** Show the file of the open project in the file manager. Fails if it is not there any more. */
  showProjectInFolder(): Promise<void>;
  /** Show the original of a file of the session in the file manager. Fails if it is not at its place. */
  showSourceInFolder(sourceId: string): Promise<void>;
  /** Path of a file dropped via drag & drop. No IPC: the bridge answers this itself (`webUtils`). */
  getPathForFile(file: File): string;
}

/** The session as a whole: fetch its view, undo and redo, change log. */
export interface SessionApi {
  /** Load a session's view without changing anything. */
  getSession(sessionId: string): Promise<SessionView>;
  /**
   * Undo or redo the last step. Returns the step's label (null if there was none), the project and the session's view,
   * if the session still exists afterwards.
   */
  undo(sessionId: string | null): Promise<HistoryResult>;
  /** Like `undo`, for redo. */
  redo(sessionId: string | null): Promise<HistoryResult>;
  /** Labels of the steps undo and redo would hit next; null = none. */
  getHistoryState(): Promise<{ undo: string | null; redo: string | null; serial: number }>;
  /**
   * Permanent change log of the project, newest steps first, each with the sessions it concerns; `before` pages
   * further back, `sessionId` and `query` narrow it.
   */
  changeLog(request: ChangeLogRequest): Promise<ChangeLogStep[]>;
  /** Save the whole change log as CSV (save dialog). Returns the path, null on cancel. */
  exportChangeLog(): Promise<string | null>;
}
