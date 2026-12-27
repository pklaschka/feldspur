/**
 * State of the main process: open project, window, running jobs. The IPC calls in ipc/ access it only through here;
 * `requireStillOpen` captures the rule for calls with `await`.
 */
import { existsSync } from "node:fs";
import { basename, join } from "node:path";
import { app, type BrowserWindow } from "electron";
import { checkProjectFile, ProjectStore, type ProjectFileProblemValues } from "@feldspur/core";
import { findSaveFailureReason } from "@feldspur/core/save-failure";
import { IPC, type ProjectInfo } from "../shared/api.ts";
import { abortExport, forgetExportOutcomes, isExportRunning } from "./export-run.ts";
import { forgetOneTimeExportFolders } from "./one-time-export-folder.ts";
import { cancelFileCheckRun } from "./file-check-run.ts";
import { refreshLastPlace, rememberProject } from "./recent.ts";
import { AutoBackup } from "./backup.ts";
import { toProjectSession } from "./material-date.ts";
import {
  defineBusyError,
  defineErrors,
  type ErrorsOf,
  defineOutsideError,
  defineStateError,
  toFeldspurError,
  toWire,
  type WireError,
} from "@feldspur/core/errors";

const E = defineErrors("main/state", {
  noProject: defineStateError(),
  projectSwitched: defineStateError(),
  openDuringExport: defineBusyError(),
  cannotOpen: defineOutsideError<{ file: string } & ProjectFileProblemValues>(),
});
/** Errors from this module; their texts live in `apps/desktop/src/renderer/errors/texts/`. */
export type StateErrors = ErrorsOf<typeof E>;

/** Collecting run per session, for cancelling. */
export const runningImports = new Map<string, AbortController>();
/** Sessions whose audio tracks are currently being analysed, for cancelling. */
export const runningAnalyses = new Map<string, AbortController>();
/** Sessions whose recordings are all being measured (“Alle Dateien messen”), for stopping when the project closes. */
export const runningVolumeMeasurements = new Map<string, AbortController>();
/** Automatic backups of the open project; `main.ts` triggers them regularly (`backup.ts`). */
export const autoBackup = new AutoBackup();

/** The open project; null while none is open. */
let store: ProjectStore | null = null;
/** The app's one window; null before it is created. */
let mainWindow: BrowserWindow | null = null;
/** Last failed open: “Sicherung als Kopie öffnen…” (open backup as copy) looks for backups there first. */
let lastFailedPath: string | null = null;

/** An error on opening a project from outside the UI that the UI has not shown yet. */
let pendingExternalOpenError: WireError | null = null;

/** The open project, if one is open. */
export function getCurrentStore(): ProjectStore | null {
  return store;
}

/** Path of the project that last failed to open; null after the next successful open. */
export function getLastFailedPath(): string | null {
  return lastFailedPath;
}

/** The main window; null before it is created (project file as an argument at startup). */
export function getMainWindow(): BrowserWindow | null {
  return mainWindow;
}

/**
 * Hands an error on opening a project from outside the UI (double click, “Open with”, the Dock) to the UI, which
 * words and shows it: kept until the UI takes it (`takePendingExternalOpenError`), and the window is told, in case its UI
 * is already listening. The UI asks once more when it starts, for an error from before the window was there.
 */
export function reportExternalOpenError(error: unknown): void {
  pendingExternalOpenError = toWire(toFeldspurError(error, "main/state"));
  mainWindow?.webContents.send(IPC.externalOpenFailed);
}

/** The error on opening from outside that the UI has not shown yet, or null; taking it clears it. */
export function takePendingExternalOpenError(): WireError | null {
  const error = pendingExternalOpenError;
  pendingExternalOpenError = null;
  return error;
}

/** The main window as parent for dialogs. */
export function getParentWindow(): BrowserWindow {
  return mainWindow!;
}

/** Takes the main window once `main.ts` has created it. */
export function setWindow(createdWindow: BrowserWindow): void {
  mainWindow = createdWindow;
}

/** The open project as the UI needs it: path, name and the list of sessions (tabs). */
export function getProjectInfo(): ProjectInfo | null {
  return store ? requireProjectInfo() : null;
}

/**
 * The open project as the UI needs it, for an IPC call that requires one; otherwise the same error as `requireStore`.
 */
export function requireProjectInfo(): ProjectInfo {
  const projectStore = requireStore();
  return {
    path: projectStore.path,
    name: projectStore.getMeta("project_name") ?? basename(projectStore.path),
    sessions: projectStore.listSessions().map((session) => toProjectSession(projectStore, session)),
  };
}

/** The open project for an IPC call that requires one; otherwise an error with a message for the UI. */
export function requireStore(): ProjectStore {
  if (!store) throw E.noProject();
  return store;
}

/**
 * After every `await` in an IPC call: is the project from before still open? Otherwise the call ends with an
 * understandable message instead of writing into a closed or different project.
 */
export function requireStillOpen(givenStore: ProjectStore): ProjectStore {
  if (store !== givenStore) throw E.projectSwitched();
  return givenStore;
}

/**
 * Wait for a job that itself still writes to the project after an `await` (first compute a checksum or level, then
 * save). If the project has been switched in the meantime, that is what counts, not the follow-up error from the closed
 * project.
 */
export async function runWhileOpen<T>(givenStore: ProjectStore, work: Promise<T>): Promise<T> {
  try {
    return await work;
  } finally {
    requireStillOpen(givenStore);
  }
}

/** Options for everything in `packages/core` that opens a project file (including checking and copying backups). */
export function getBindingOptions(): { nativeBinding?: string } {
  const nativeBinding = findNativeBinding();
  return nativeBinding ? { nativeBinding } : {};
}

/** Close the project; before that, back up changes since the last automatic backup. */
export function closeStore(): void {
  if (!store) return;
  // A running analysis, collecting run, check of originals or export reads and writes this project; it ends with the
  // project. A search for originals cannot stop early; it ends as usual and then names the switch (`runWhileOpen`).
  for (const controller of runningAnalyses.values()) controller.abort();
  for (const controller of runningVolumeMeasurements.values()) controller.abort();
  for (const controller of runningImports.values()) controller.abort();
  cancelFileCheckRun();
  abortExport();
  forgetExportOutcomes();
  forgetOneTimeExportFolders();
  autoBackup.detach();
  refreshLastPlace(store);
  store.close();
  store = null;
}

/**
 * Open or create a project. An existing file is checked first (complete, not damaged, a Feldspur project); if that
 * fails, the previous project stays open.
 *
 * @param options.create Create a new project file at `projectFilePath` instead of opening one.
 * @param options.fresh The file holds a state of its own (just created, or a copy of a backup): no automatic backup on
 *   opening. Default: as `create`.
 */
export function openStore(projectFilePath: string, options: { create: boolean; fresh?: boolean }): ProjectInfo {
  if (isExportRunning()) throw E.openDuringExport();
  const { create, fresh = create } = options;
  const bindingOptions = getBindingOptions();
  if (!create) {
    const projectFileCheck = checkProjectFile(projectFilePath, bindingOptions);
    if (!projectFileCheck.ok) {
      lastFailedPath = projectFilePath;
      // The way to a backup is offered where the error shows (“Sicherung als Kopie öffnen…”), not in its text.
      const { problemValues, detail } = projectFileCheck;
      throw E.cannotOpen({ file: basename(projectFilePath), ...problemValues }, { detail });
    }
  }
  // First open the new project, then close the old one: if opening fails (for instance because no backup can be made
  // before a migration), the previous project remains usable.
  const openedStore = create
    ? ProjectStore.create(projectFilePath, {
        projectName: basename(projectFilePath).replace(/\.feldspur$/, ""),
        ...bindingOptions,
      })
    : openExistingStore(projectFilePath);
  closeStore();
  store = openedStore;
  lastFailedPath = null;
  autoBackup.attach(store, { fresh });
  const projectInfo = requireProjectInfo();
  mainWindow?.setTitle(`Feldspur · ${projectInfo.name}`);
  rememberProject(projectInfo.path, projectInfo.name);
  return projectInfo;
}

/** The bundled app loads better-sqlite3 via a file next to the app (see scripts/fetch-electron-sqlite.mjs). */
function findNativeBinding(): string | undefined {
  const candidates = [
    join(process.resourcesPath ?? "", "native", "better_sqlite3.node"),
    join(app.getAppPath(), "native", `${process.platform}-${process.arch}`, "better_sqlite3.node"),
  ];
  return candidates.find((candidatePath) => existsSync(candidatePath));
}

/**
 * Opens an existing project file and updates one from an older version. That writes, which the check before cannot
 * know: a file that may only be read is reported like the other files that cannot be opened.
 */
function openExistingStore(projectFilePath: string): ProjectStore {
  try {
    return ProjectStore.open(projectFilePath, { ...getBindingOptions(), backupBeforeMigration: true });
  } catch (error) {
    if (findSaveFailureReason(error) !== "readOnly") throw error;
    lastFailedPath = projectFilePath;
    throw E.cannotOpen({ file: basename(projectFilePath), problem: "readOnly" }, { cause: error });
  }
}
