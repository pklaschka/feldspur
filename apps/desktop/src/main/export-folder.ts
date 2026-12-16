/**
 * Where exports are written: the folder of a session's export inside the chosen folder, and the montage caches. Used by
 * the “Ausgeben” (export) step (`export.ts`) and the project folder of all sessions (`project-export-folder.ts`).
 */
import { join, resolve } from "node:path";
import { app } from "electron";
import type { ProjectStore } from "@feldspur/core";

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
