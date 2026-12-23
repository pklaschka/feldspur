/**
 * Where exports are written: the project's export folder and how it stands, the folder of a session's export inside
 * it, and the montage caches. Used by the export of a session (`export.ts`), of all sessions (`project-export.ts`) and
 * what the UI shows before one (`session-export-overview.ts`, `project-export-overview.ts`).
 */
import { accessSync, constants, readdirSync, statSync } from "node:fs";
import { dirname, join } from "node:path";
import { app } from "electron";
import type { ProjectStore } from "@feldspur/core";
import { EXPORT_FILE_NAME_BY_KIND, isSamePath, getExportSessionIds, toPathKey } from "@feldspur/media";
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

/** What the system puts into folders by itself; does not make a folder someone's own. */
const SYSTEM_FILE_NAME = /^(?:\..*|Thumbs\.db|desktop\.ini)$/i;

/** A folder a session could be exported into. */
interface SessionFolder {
  dir: string;
  /** Common name prefix of the export's files. */
  baseName: string;
  sessionId: string;
}

/**
 * Whether the export in a folder says that it comes from another session (`getExportSessionIds`): one of another
 * project with the same date and title, for example of a colleague on a shared network drive.
 */
const isOfOtherSession = ({ dir, baseName, sessionId }: SessionFolder): boolean =>
  [...getExportSessionIds(dir, baseName)].some((exportedSessionId) => exportedSessionId !== sessionId);

/**
 * Whether something lies in a folder that no export of this session made: a folder like “2026-09-14_Wochenmarkt” is
 * easily one the person created, with their own files in it. An empty one is free. An export says itself which session
 * it comes from; one from up to v0.5.0 does not and counts as this session's by the names of its document variables or
 * companion log.
 */
function isForeignFolder(sessionFolder: SessionFolder): boolean {
  const { dir, baseName } = sessionFolder;
  let fileNames: string[];
  try {
    fileNames = readdirSync(dir).filter((fileName) => !SYSTEM_FILE_NAME.test(fileName));
  } catch (error) {
    return (error as NodeJS.ErrnoException).code !== "ENOENT";
  }
  if (!fileNames.length) return false;
  const pathKeysInFolder = new Set(fileNames.map((fileName) => toPathKey(join(dir, fileName))));
  const isExport = [
    EXPORT_FILE_NAME_BY_KIND.documentVariables(baseName),
    EXPORT_FILE_NAME_BY_KIND.companionLog(baseName),
  ].some((fileName) => pathKeysInFolder.has(toPathKey(join(dir, fileName))));
  return !isExport || isOfOtherSession(sessionFolder);
}

/**
 * Export folder inside the chosen folder `targetExportDir`: `<baseName>`, unless an export of another session or a
 * folder of the person's own has that name. Then `<baseName> (2)`, `<baseName> (3)` …: the first folder that is free
 * (#230). Sessions of this project with the same date and title already differ in `baseName` (`getBaseName`). If this
 * session has already exported into one of these folders, it stays there even if a lower one has become free.
 */
export function getSessionExportDir(
  store: ProjectStore,
  sessionId: string,
  targetExportDir: string,
  baseName: string,
): string {
  const takenPathKeys = new Set<string>();
  for (const otherSession of store.listSessions()) {
    const otherDir = otherSession.id === sessionId ? undefined : store.getExportRecord(otherSession.id)?.dir;
    if (otherDir) takenPathKeys.add(toPathKey(otherDir));
  }
  const ownDir = store.getExportRecord(sessionId)?.dir;
  const basePathKey = toPathKey(join(targetExportDir, baseName));
  if (
    ownDir &&
    !takenPathKeys.has(toPathKey(ownDir)) &&
    toPathKey(ownDir).startsWith(basePathKey) &&
    /^(?: \(\d+\))?$/.test(toPathKey(ownDir).slice(basePathKey.length)) &&
    !isOfOtherSession({ dir: ownDir, baseName, sessionId })
  )
    return ownDir;
  for (let attempt = 1; ; attempt++) {
    const dir = join(targetExportDir, attempt === 1 ? baseName : `${baseName} (${attempt})`);
    if (!takenPathKeys.has(toPathKey(dir)) && !isForeignFolder({ dir, baseName, sessionId })) return dir;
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
