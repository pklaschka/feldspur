/**
 * Opening and closing a project, and what begins and ends with one: its automatic backups, its running jobs, what an
 * export remembers, and its place in the recent list. `open-project.ts` holds the project meanwhile.
 */
import { basename } from "node:path";
import { checkProjectFile, ProjectStore, type ProjectFileProblemValues } from "@feldspur/core";
import { findSaveFailureReason } from "@feldspur/core/save-failure";
import {
  defineBusyError,
  defineErrors,
  defineOutsideError,
  type ErrorsOf,
  toFeldspurError,
  toWire,
  type WireError,
} from "@feldspur/core/errors";
import { IPC, type ProjectInfo } from "../../shared/api/index.ts";
import { abortExport, forgetExportOutcomes, forgetOneTimeExportFolders, isExportRunning } from "../export/index.ts";
import { cancelFileCheckRun } from "../material/index.ts";
import { AutoBackup, refreshLastPlace, rememberProject } from "../project/index.ts";
import { getMainWindow } from "../window/index.ts";
import { getCurrentStore, requireProjectInfo, setCurrentStore } from "../open-project.ts";
import { runningAnalyses, runningImports, runningVolumeMeasurements } from "../running-jobs.ts";
import { getBindingOptions } from "../native-binding.ts";

const E = defineErrors("main/project-lifecycle", {
  openDuringExport: defineBusyError(),
  cannotOpen: defineOutsideError<{ file: string } & ProjectFileProblemValues>(),
});
/** Errors from this module; their texts live in `apps/desktop/src/renderer/errors/texts/`. */
export type ProjectLifecycleErrors = ErrorsOf<typeof E>;

/** Automatic backups of the open project; `main.ts` triggers them regularly (`backup.ts`). */
export const autoBackup = new AutoBackup();

/** Last failed open: “Sicherung als Kopie öffnen…” (open backup as copy) looks for backups there first. */
let lastFailedPath: string | null = null;

/** An error on opening a project from outside the UI that the UI has not shown yet. */
let pendingExternalOpenError: WireError | null = null;

/** Path of the project that last failed to open; null after the next successful open. */
export function getLastFailedPath(): string | null {
  return lastFailedPath;
}

/**
 * Hands an error on opening a project from outside the UI (double click, “Open with”, the Dock) to the UI, which
 * words and shows it: kept until the UI takes it (`takePendingExternalOpenError`), and the window is told, in case its
 * UI is already listening. The UI asks once more when it starts, for an error from before the window was there.
 */
export function reportExternalOpenError(error: unknown): void {
  pendingExternalOpenError = toWire(toFeldspurError(error, "main/project-lifecycle"));
  getMainWindow()?.webContents.send(IPC.externalOpenFailed);
}

/** The error on opening from outside that the UI has not shown yet, or null; taking it clears it. */
export function takePendingExternalOpenError(): WireError | null {
  const error = pendingExternalOpenError;
  pendingExternalOpenError = null;
  return error;
}

/** Close the project; before that, back up changes since the last automatic backup. */
export function closeStore(): void {
  const store = getCurrentStore();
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
  setCurrentStore(null);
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
  setCurrentStore(openedStore);
  lastFailedPath = null;
  autoBackup.attach(openedStore, { fresh });
  const projectInfo = requireProjectInfo();
  getMainWindow()?.setTitle(`Feldspur · ${projectInfo.name}`);
  rememberProject(projectInfo.path, projectInfo.name);
  return projectInfo;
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
