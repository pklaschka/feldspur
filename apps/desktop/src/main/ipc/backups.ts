/**
 * IPC calls for backups (“Sicherungen” in “Projekt und Datensatz”, `apps/desktop/src/renderer/project/Backups.tsx`):
 * write one by hand, open one as a copy, show their folder. The list itself and the automatic backups come from
 * `../backup.ts`.
 */
import { existsSync, mkdirSync, statSync } from "node:fs";
import { basename, resolve } from "node:path";
import { dialog, shell } from "electron";
import {
  checkProjectFile,
  copyProjectFile,
  getBackupDir,
  getBackups,
  getNextBackupPath,
  type ProjectFileProblem,
} from "@feldspur/core";
import { busy, defineErrors, type ErrorsOf, input, outside } from "@feldspur/core/errors";
import { getNowIso } from "@feldspur/core/time";
import { IPC, type BackupCopyRequest, type ProjectInfo } from "../../shared/api.ts";
import { getBackupCopyPath } from "../backup.ts";
import { exportRunning } from "../export.ts";
import {
  getBindingOptions,
  getCurrentStore,
  getLastFailedPath,
  getParentWindow,
  openStore,
  requireStillOpen,
  requireStore,
} from "../state.ts";
import { getNativeText } from "../native-texts.ts";
import { handle } from "./handle.ts";

const E = defineErrors("main/ipc/backups", {
  backupUnreadable: outside<{ problem: ProjectFileProblem; detail: string }>(),
  copyWouldReplaceProject: input(),
  copyNeedsOtherName: input(),
  copyPathTaken: input<{ path: string }>(),
  openDuringExport: busy(),
});
/** Errors from this module; their texts live in `apps/desktop/src/renderer/errors/texts/`. */
export type BackupIpcErrors = ErrorsOf<typeof E>;

/** Filter of the file dialogs: project files only. */
const getProjectFilesFilter = () => [{ name: getNativeText("projectFiles"), extensions: ["feldspur"] }];

/** A path from a save dialog, with the ending of a project file. */
const toProjectFilePath = (path: string) => (path.endsWith(".feldspur") ? path : `${path}.feldspur`);

/** The project the backups belong to: the open one, or the one that just failed to open. */
const getBackedUpProjectPath = () => getLastFailedPath() ?? getCurrentStore()?.path ?? null;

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

/**
 * A backup file that is not in the list, and where its copy goes, both asked with the system's dialogs.
 *
 * @returns null if either dialog was cancelled.
 */
async function askForOtherBackupCopy(): Promise<BackupCopyRequest | null> {
  const near = getBackedUpProjectPath();
  const dir = near ? getBackupDir(near) : undefined;
  const dialogResult = await dialog.showOpenDialog(getParentWindow(), {
    title: getNativeText("openBackupCopy"),
    defaultPath: dir && existsSync(dir) ? dir : (near ?? undefined),
    properties: ["openFile"],
    filters: getProjectFilesFilter(),
  });
  const backupPath = dialogResult.filePaths[0];
  if (dialogResult.canceled || !backupPath) return null;
  // Before asking where the copy goes: an unreadable file needs no place.
  requireReadableBackup(backupPath);
  const listed = near ? getBackups(near).find((backup) => backup.path === backupPath) : undefined;
  const createdEpochMs = listed
    ? Temporal.Instant.from(listed.createdAt).epochMilliseconds
    : statSync(backupPath).mtimeMs;
  const copyPath = await askForCopyPath(getBackupCopyPath(near, backupPath, createdEpochMs));
  return copyPath ? { backupPath, copyPath } : null;
}

/** Throws unless the file can be opened as a Feldspur project. */
function requireReadableBackup(backupPath: string): void {
  const projectFileCheck = checkProjectFile(backupPath, getBindingOptions());
  if (!projectFileCheck.ok) {
    const { problem, detail } = projectFileCheck;
    throw E.backupUnreadable({ problem, detail });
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
  // The save dialog asks before replacing a file; a path from the sheet has not been asked about.
  if (existsSync(copyPath)) throw E.copyPathTaken({ path: copyPath });
  if (exportRunning()) throw E.openDuringExport();
  copyProjectFile(backupPath, copyPath, getBindingOptions());
  // `fresh`: the copy is its own state; an automatic backup right on opening would be pointless.
  const projectInfo = openStore(copyPath, false, true);
  // Where the copy came from is stored in the project file and as a step in the change log.
  const store = requireStore();
  store.history.record("Aus Sicherung wiederhergestellt", () => {
    store.setMeta("restored_from", basename(backupPath));
    store.setMeta("restored_at", getNowIso());
  });
  store.history.clear();
  return projectInfo;
}

/** Registers the calls for backups. */
export function registerBackupsIpc(): void {
  handle(IPC.createBackup, async () => {
    const store = requireStore();
    mkdirSync(getBackupDir(store.path), { recursive: true });
    const dialogResult = await dialog.showSaveDialog(getParentWindow(), {
      title: getNativeText("createBackup"),
      defaultPath: getNextBackupPath(store.path, "manual"),
      filters: getProjectFilesFilter(),
    });
    if (dialogResult.canceled || !dialogResult.filePath) return null;
    const dest = toProjectFilePath(dialogResult.filePath);
    requireStillOpen(store).backupTo(dest);
    return dest;
  });
  handle(IPC.chooseBackupCopyPath, (_event, suggestedPath: string) => askForCopyPath(String(suggestedPath)));
  // Without a request, both the backup and the place of its copy are asked with the system's dialogs.
  handle(IPC.openBackupCopy, async (_event, request?: BackupCopyRequest) => {
    const chosen = request ?? (await askForOtherBackupCopy());
    return chosen ? openBackupCopy(chosen) : null;
  });
  handle(IPC.showBackupFolder, async () => {
    const dir = getBackupDir(requireStore().path);
    mkdirSync(dir, { recursive: true });
    await shell.openPath(dir);
  });
}
