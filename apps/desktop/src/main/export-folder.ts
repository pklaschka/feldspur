/**
 * Where exports are written: the project's output folder and how it stands, the folder of a session's export inside
 * it, and the montage caches. Used by the export of a session (`export.ts`), of all sessions (`project-export.ts`) and
 * what the UI shows before one (`session-output-overview.ts`, `project-output-overview.ts`).
 */
import { accessSync, constants, statSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { app } from "electron";
import type { ProjectStore } from "@feldspur/core";
import { defineErrors, missing, type ErrorsOf } from "@feldspur/core/errors";
import type { OutputDirState } from "../shared/api.ts";

const E = defineErrors("main/export-folder", {
  /** The folder to export into is not there, and neither is the one around it (a drive is unplugged). */
  outputDirMissing: missing<{ dir: string }>(),
});
/** Errors from this module; their texts live in `apps/desktop/src/renderer/errors/texts/`. */
export type ExportFolderErrors = ErrorsOf<typeof E>;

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

/**
 * How a folder to export into stands. A folder that is not there counts as ready if the one around it is there and
 * writable: the export creates it. Otherwise it is missing, and nothing is created: where a drive is unplugged, a new
 * folder of the same name would fill the wrong disk.
 */
export function getOutputDirState(outputDir: string | null): OutputDirState {
  if (!outputDir) return "notChosen";
  if (isFolder(outputDir)) return isWritable(outputDir) ? "ready" : "notWritable";
  const surroundingDir = dirname(outputDir);
  return isFolder(surroundingDir) && isWritable(surroundingDir) ? "ready" : "missing";
}

/** @throws `outputDirMissing` if the folder is not there and may not be created. */
export function requireOutputDir(dir: string): void {
  if (getOutputDirState(dir) === "missing") throw E.outputDirMissing({ dir });
}

/** Whether two paths name the same folder, regardless of case (macOS and Windows mostly do not distinguish it). */
export const isSamePath = (pathA: string, pathB: string) =>
  resolve(pathA).toLowerCase() === resolve(pathB).toLowerCase();

/**
 * Export folder inside the chosen folder `parentDir`: `<baseName>`, unless another session of this project has already
 * exported there (same date and same title, or titles that differ only in characters not allowed in file names). Then
 * `<baseName> (2)`, `<baseName> (3)` …: the first folder no other session occupies (#230). Case does not matter because
 * macOS and Windows mostly do not distinguish it in file names. If this session has already exported into one of these
 * folders, it stays there even if a lower one has become free.
 */
export function getExportDir(store: ProjectStore, sessionId: string, parentDir: string, baseName: string): string {
  const toFolderKey = (dir: string) => resolve(dir).toLowerCase();
  const takenFolderKeys = new Set<string>();
  for (const otherSession of store.listSessions()) {
    const otherDir = otherSession.id === sessionId ? undefined : store.getExportRecord(otherSession.id)?.dir;
    if (otherDir) takenFolderKeys.add(toFolderKey(otherDir));
  }
  const ownDir = store.getExportRecord(sessionId)?.dir;
  const baseFolderKey = toFolderKey(join(parentDir, baseName));
  if (
    ownDir &&
    !takenFolderKeys.has(toFolderKey(ownDir)) &&
    toFolderKey(ownDir).startsWith(baseFolderKey) &&
    /^(?: \(\d+\))?$/.test(toFolderKey(ownDir).slice(baseFolderKey.length))
  )
    return ownDir;
  for (let attempt = 1; ; attempt++) {
    const dir = join(parentDir, attempt === 1 ? baseName : `${baseName} (${attempt})`);
    if (!takenFolderKeys.has(toFolderKey(dir))) return dir;
  }
}

/** Folder of the montage caches, one subfolder per session. */
export function getMontageCacheRoot(): string {
  return join(app.getPath("userData"), "Montage-Zwischenspeicher");
}
