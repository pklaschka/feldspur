/**
 * IPC calls for backups (“Sicherungen” in “Projekt und Datensatz”, `apps/desktop/src/renderer/project/backups/Backups.tsx`):
 * list them, write one by hand, open one as a copy, show their folder. The list itself and the automatic backups come
 * from `../project/backup.ts`.
 */
import { existsSync, mkdirSync, statSync } from "node:fs";
import { basename, resolve } from "node:path";
import { dialog, shell } from "electron";
import {
  checkProjectFile,
  copyProjectFile,
  getBackupFolder,
  getBackups,
  getNextBackupPath,
  type ProjectFileProblemValues,
} from "@feldspur/core";
import {
  defineBusyError,
  defineErrors,
  type ErrorsOf,
  defineInputError,
  defineOutsideError,
} from "@feldspur/core/errors";
import { getNowIso } from "@feldspur/core/time";
import { IPC, type BackupCopyRequest, type ProjectInfo } from "../../shared/api/index.ts";
import { log } from "@feldspur/media";
import { getBackupCopyPath } from "../project/index.ts";
import { isExportRunning } from "../export/index.ts";
import { allowShowingInFolder } from "../file-manager/index.ts";
import { getNativeText, getParentWindow } from "../window/index.ts";
import { handle } from "./handle.ts";
import { autoBackup, getLastFailedPath, openStore, switchProject } from "../project-lifecycle/index.ts";
import { getBindingOptions } from "../native-binding.ts";
import { getCurrentStore, requireStore } from "../open-project.ts";

const E = defineErrors("main/ipc/backups", {
  backupUnreadable: defineOutsideError<ProjectFileProblemValues>(),
  backupFolderNotShown: defineOutsideError<{ path: string }>(),
  copyWouldReplaceProject: defineInputError(),
  copyNeedsOtherName: defineInputError(),
  copyPathTaken: defineInputError<{ path: string }>(),
  openDuringExport: defineBusyError(),
});
/** Errors from this module; their texts live in `apps/desktop/src/renderer/errors/texts/`. */
export type BackupIpcErrors = ErrorsOf<typeof E>;

/** Registers the calls for backups. */
export function registerBackupsIpc(): void {
  handle(IPC.getBackups, () => {
    const backupOverview = autoBackup.getOverview();
    // Each row of the list can show its backup in the file manager.
    for (const backup of backupOverview?.backups ?? []) allowShowingInFolder(backup.path);
    return backupOverview;
  });
  // “Jetzt sichern” asks nothing: a backup by hand is stored in the backup folder like the automatic ones and is kept.
  handle(IPC.createBackup, () => {
    const store = requireStore();
    const backupPath = getNextBackupPath(store.path, "manual");
    store.backupTo(backupPath);
    log("backup", `backup by hand ${backupPath}`);
    return backupPath;
  });
  handle(IPC.chooseBackupCopyPath, (_event, suggestedPath: string) => askForCopyPath(String(suggestedPath)));
  // Without a request, both the backup and the place of its copy are asked with the system's dialogs.
  handle(IPC.openBackupCopy, async (_event, request?: BackupCopyRequest) => {
    const copyRequest = request ?? (await askForOtherBackupCopy());
    return copyRequest ? switchProject(() => openBackupCopy(copyRequest)) : null;
  });
  handle(IPC.showBackupFolder, async () => {
    const backupFolder = getBackupFolder(requireStore().path);
    mkdirSync(backupFolder, { recursive: true });
    // `openPath` does not throw: it answers with the system's message, empty when the folder opened.
    const systemMessage = await shell.openPath(backupFolder);
    if (systemMessage) throw E.backupFolderNotShown({ path: backupFolder }, { detail: systemMessage });
  });
}

/**
 * A backup file that is not in the list, and where its copy goes, both asked with the system's dialogs.
 *
 * @returns null if either dialog was cancelled.
 */
async function askForOtherBackupCopy(): Promise<BackupCopyRequest | null> {
  const projectPath = getBackedUpProjectPath();
  const backupFolder = projectPath ? getBackupFolder(projectPath) : undefined;
  const dialogResult = await dialog.showOpenDialog(getParentWindow(), {
    title: getNativeText("openBackupCopy"),
    defaultPath: backupFolder && existsSync(backupFolder) ? backupFolder : (projectPath ?? undefined),
    properties: ["openFile"],
    filters: getProjectFilesFilter(),
  });
  const backupPath = dialogResult.filePaths[0];
  if (dialogResult.canceled || !backupPath) return null;
  // Before asking where the copy goes: an unreadable file needs no place.
  requireReadableBackup(backupPath);
  const listedBackup = projectPath ? getBackups(projectPath).find((backup) => backup.path === backupPath) : undefined;
  const createdEpochMs = listedBackup
    ? Temporal.Instant.from(listedBackup.createdAt).epochMilliseconds
    : statSync(backupPath).mtimeMs;
  const copyPath = await askForCopyPath(getBackupCopyPath(projectPath, backupPath, createdEpochMs));
  return copyPath ? { backupPath, copyPath } : null;
}

/** Filter of the file dialogs: project files only. */
function getProjectFilesFilter() {
  return [{ name: getNativeText("projectFiles"), extensions: ["feldspur"] }];
}

/** The project the backups belong to: the open one, or the one that just failed to open. */
function getBackedUpProjectPath() {
  return getLastFailedPath() ?? getCurrentStore()?.path ?? null;
}

/**
 * Where the copy goes, asked with the system's save dialog.
 *
 * @returns The chosen path with the ending `.feldspur`; null if the dialog was cancelled.
 */
async function askForCopyPath(suggestedPath: string): Promise<string | null> {
  const dialogResult = await dialog.showSaveDialog(getParentWindow(), {
    title: getNativeText("saveBackupCopy"),
    defaultPath: suggestedPath,
    filters: getProjectFilesFilter(),
  });
  return dialogResult.canceled || !dialogResult.filePath ? null : toProjectFilePath(dialogResult.filePath);
}

/** A path from a save dialog, with the ending of a project file. */
function toProjectFilePath(path: string) {
  return path.endsWith(".feldspur") ? path : `${path}.feldspur`;
}

/** Throws unless the file can be opened as a Feldspur project. */
function requireReadableBackup(backupPath: string): void {
  const projectFileCheck = checkProjectFile(backupPath, getBindingOptions());
  if (!projectFileCheck.ok) {
    const { problemValues, detail } = projectFileCheck;
    throw E.backupUnreadable(problemValues, { detail });
  }
}

/** Copies a backup to the given place and opens the copy as the project, noting where it came from. */
function openBackupCopy(request: BackupCopyRequest): ProjectInfo {
  const { backupPath } = request;
  const copyPath = toProjectFilePath(request.copyPath);
  requireReadableBackup(backupPath);
  const openPath = getCurrentStore()?.path;
  if (openPath && resolve(copyPath) === resolve(openPath)) throw E.copyWouldReplaceProject();
  if (resolve(copyPath) === resolve(backupPath)) throw E.copyNeedsOtherName();
  if (isExportRunning()) throw E.openDuringExport();
  copyToNewFile(backupPath, copyPath);
  // `fresh`: the copy is its own state; an automatic backup right on opening would be pointless.
  const projectInfo = openStore(copyPath, { create: false, fresh: true });
  // Where the copy came from is stored in the project file and as a step in the change log.
  const store = requireStore();
  store.history.record("Aus Sicherung wiederhergestellt", () => {
    store.setMeta("restored_from", basename(backupPath));
    store.setMeta("restored_at", getNowIso());
  });
  store.history.clear();
  return projectInfo;
}

/**
 * Copies a backup into a new file. Never over a file that is there: a path from the sheet has not been asked about,
 * and a file can appear there between any check and the copy, so the copy itself claims the name (`exclusive`).
 */
function copyToNewFile(backupPath: string, copyPath: string): void {
  try {
    copyProjectFile(backupPath, copyPath, { ...getBindingOptions(), exclusive: true });
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "EEXIST") throw E.copyPathTaken({ path: copyPath }, { cause: error });
    throw error;
  }
}
