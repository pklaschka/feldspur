/**
 * Where exports are written: the project's export folder and how it stands, the folder of a session's export inside
 * it, and the montage caches. Used by the export of a session (`export.ts`), of all sessions (`project-export.ts`) and
 * what the UI shows before one (`session-export-overview.ts`, `project-export-overview.ts`).
 */
import { accessSync, constants, readdirSync, statSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { app } from "electron";
import type { ProjectStore } from "@feldspur/core";
import { EXPORT_FILE_NAME_BY_KIND } from "@feldspur/media";
import type { ExportDirState } from "../shared/api.ts";

/** Whether `path` is a folder; false also if it cannot be looked at. */
function isFolder(path: string): boolean {
  try {
    return statSync(path).isDirectory();
  } catch {
    return false;
  }
}

/** Whether Feldspur may write into a folder, as far as the system says so beforehand. */
function isWritable(dir: string): boolean {
  try {
    accessSync(dir, constants.W_OK);
    return true;
  } catch {
    return false;
  }
}

/** How a folder to export into stands; an export never creates it (`requireExportDir` in `packages/media`). */
export function getExportDirState(exportDir: string | null): ExportDirState {
  if (!exportDir) return "notChosen";
  if (!isFolder(exportDir)) return "missing";
  return isWritable(exportDir) ? "ready" : "notWritable";
}

/** Whether two paths name the same folder, regardless of case (macOS and Windows mostly do not distinguish it). */
export const isSamePath = (pathA: string, pathB: string) =>
  resolve(pathA).toLowerCase() === resolve(pathB).toLowerCase();

/** What the system puts into folders by itself; does not make a folder someone's own. */
const SYSTEM_FILE_NAME = /^(?:\..*|Thumbs\.db|desktop\.ini)$/i;

/**
 * Whether something lies at `dir` that no export of Feldspur made: a folder like “2026-09-14_Wochenmarkt” is easily one
 * the person created, with their own files in it. An export's folder shows by the names of its document variables or
 * companion log; an empty one is free.
 */
function isForeignFolder(dir: string, baseName: string): boolean {
  let fileNames: string[];
  try {
    fileNames = readdirSync(dir).filter((fileName) => !SYSTEM_FILE_NAME.test(fileName));
  } catch (error) {
    return (error as NodeJS.ErrnoException).code !== "ENOENT";
  }
  const exportFileNames = [
    EXPORT_FILE_NAME_BY_KIND.documentVariables(baseName),
    EXPORT_FILE_NAME_BY_KIND.companionLog(baseName),
  ];
  return fileNames.length > 0 && !exportFileNames.some((fileName) => fileNames.includes(fileName));
}

/**
 * Export folder inside the chosen folder `targetExportDir`: `<baseName>`, unless another session of this project has
 * already exported there (same date and same title, or titles that differ only in what a file name leaves out), or a
 * folder of the person's own has that name. Then `<baseName> (2)`, `<baseName> (3)` …: the first folder that is free
 * (#230). Case does not matter because macOS and Windows mostly do not distinguish it in file names. If this session
 * has already exported into one of these folders, it stays there even if a lower one has become free.
 */
export function getSessionExportDir(
  store: ProjectStore,
  sessionId: string,
  targetExportDir: string,
  baseName: string,
): string {
  const toFolderKey = (dir: string) => resolve(dir).toLowerCase();
  const takenFolderKeys = new Set<string>();
  for (const otherSession of store.listSessions()) {
    const otherDir = otherSession.id === sessionId ? undefined : store.getExportRecord(otherSession.id)?.dir;
    if (otherDir) takenFolderKeys.add(toFolderKey(otherDir));
  }
  const ownDir = store.getExportRecord(sessionId)?.dir;
  const baseFolderKey = toFolderKey(join(targetExportDir, baseName));
  if (
    ownDir &&
    !takenFolderKeys.has(toFolderKey(ownDir)) &&
    toFolderKey(ownDir).startsWith(baseFolderKey) &&
    /^(?: \(\d+\))?$/.test(toFolderKey(ownDir).slice(baseFolderKey.length))
  )
    return ownDir;
  for (let attempt = 1; ; attempt++) {
    const dir = join(targetExportDir, attempt === 1 ? baseName : `${baseName} (${attempt})`);
    if (!takenFolderKeys.has(toFolderKey(dir)) && !isForeignFolder(dir, baseName)) return dir;
  }
}

/**
 * The folder of a session's last export, if an export into `dir` leaves it behind next to it. Ask before the export is
 * recorded, which makes `dir` the last one.
 *
 * @returns null if the last export lies in `dir` itself, in another export folder (chosen on purpose) or nowhere.
 */
export function findFormerSessionExportDir(store: ProjectStore, sessionId: string, dir: string): string | null {
  const lastExportDir = store.getExportRecord(sessionId)?.dir;
  if (!lastExportDir || isSamePath(lastExportDir, dir)) return null;
  return isSamePath(dirname(lastExportDir), dirname(dir)) && isFolder(lastExportDir) ? lastExportDir : null;
}

/** Folder of the montage caches, one subfolder per session. */
export function getMontageCacheRoot(): string {
  return join(app.getPath("userData"), "Montage-Zwischenspeicher");
}
