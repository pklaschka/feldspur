/**
 * Where exports are written: the project's export folder and how it stands, the folder of a session's export inside
 * it, and the montage caches. Used by the export of a session (`export.ts`), of all sessions (`project-export.ts`) and
 * what the UI shows before one (`session-export-overview.ts`, `project-export-overview.ts`).
 */
import { accessSync, constants, existsSync, readdirSync, statSync } from "node:fs";
import { dirname, join } from "node:path";
import { app } from "electron";
import type { ExportRecord, ProjectStore } from "@feldspur/core";
import {
  EXPORT_FILE_NAME_BY_KIND,
  getExportSessionIds,
  getFileStampText,
  isSamePath,
  toPathKey,
} from "@feldspur/media";
import type { ExportDirState } from "../shared/api.ts";

/** Whether `path` is a folder; false also if it cannot be looked at. */
export function isFolder(path: string): boolean {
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
 * Whether what lies in the folder of one of the session's own records is still that export. The record outlives the
 * folder: the person may have deleted it and put one of their own in its place, or another drive has the same path.
 * One file of the export is enough, by its name or untouched since; an export that did not finish may have left none
 * that the record names.
 */
function isExportStillThere({ dir, files, fileStamps, isIncomplete }: ExportRecord, sessionFolder: SessionFolder) {
  if (isOfOtherSession(sessionFolder)) return false;
  if (isIncomplete || !isForeignFolder(sessionFolder)) return true;
  return files.some((fileName) => {
    const path = join(dir, fileName);
    if (!existsSync(path)) return false;
    return fileName.startsWith(sessionFolder.baseName) || getFileStampText(path) === fileStamps[fileName];
  });
}

/**
 * Export folder inside the chosen folder `targetExportDir`: `<baseName>`, unless an export of another session or a
 * folder of the person's own has that name. Then `<baseName> (2)`, `<baseName> (3)` …: the first folder that is free
 * (#230). Sessions of this project with the same date and title already differ in `baseName` (`getBaseName`). If this
 * session has already exported into one of these folders and the export is still there, it stays there even if a lower
 * one has become free.
 */
export function getSessionExportDir(
  store: ProjectStore,
  sessionId: string,
  targetExportDir: string,
  baseName: string,
): string {
  const takenPathKeys = new Set<string>();
  for (const otherSession of store.listSessions()) {
    if (otherSession.id === sessionId) continue;
    for (const { dir } of store.listExportRecords(otherSession.id)) takenPathKeys.add(toPathKey(dir));
  }
  const basePathKey = toPathKey(join(targetExportDir, baseName));
  const ownExportRecords = store.listExportRecords(sessionId);
  const ownExport = ownExportRecords.find((exportRecord) => {
    const { dir } = exportRecord;
    const pathKey = toPathKey(dir);
    const isNamedLikeSession =
      pathKey.startsWith(basePathKey) && /^(?: \(\d+\))?$/.test(pathKey.slice(basePathKey.length));
    return (
      isNamedLikeSession &&
      !takenPathKeys.has(pathKey) &&
      isExportStillThere(exportRecord, { dir, baseName, sessionId })
    );
  });
  if (ownExport) return ownExport.dir;
  for (let attempt = 1; ; attempt++) {
    const newDir = join(targetExportDir, attempt === 1 ? baseName : `${baseName} (${attempt})`);
    // As the session's record spells the folder, if it has one: the record goes on under that spelling
    // (`createExportRecordSaver`), and where upper and lower case differ (Linux) another spelling is another folder.
    const dir = ownExportRecords.find((exportRecord) => isSamePath(exportRecord.dir, newDir))?.dir ?? newDir;
    if (!takenPathKeys.has(toPathKey(dir)) && !isForeignFolder({ dir, baseName, sessionId })) return dir;
  }
}

/**
 * The session's export in an export folder: the one in the folder where the next one goes, otherwise the newest in
 * another subfolder (the session was renamed since).
 *
 * @param options.getSessionExportDir Where the next export goes; only asked if the session has several exports there.
 * @returns null if none of the session's exports lies in the export folder.
 */
export function findExportRecordInFolder(
  store: ProjectStore,
  sessionId: string,
  options: { exportDir: string; getSessionExportDir: () => string },
): ExportRecord | null {
  const recordsInFolder = store
    .listExportRecords(sessionId)
    .filter((exportRecord) => isSamePath(dirname(exportRecord.dir), options.exportDir));
  if (recordsInFolder.length <= 1) return recordsInFolder[0] ?? null;
  const sessionExportDir = options.getSessionExportDir();
  return recordsInFolder.find(({ dir }) => isSamePath(dir, sessionExportDir)) ?? recordsInFolder[0]!;
}

/**
 * The folder of a session's last export, if an export into `dir` leaves it behind next to it. Ask before the export
 * writes: from then on its own record is the newest.
 *
 * @returns null if the last finished export into this export folder lies in `dir` itself, or if there was none.
 */
export function findFormerSessionExportDir(store: ProjectStore, sessionId: string, dir: string): string | null {
  const formerDir = store
    .listExportRecords(sessionId)
    .find((exportRecord) => !exportRecord.isIncomplete && isSamePath(dirname(exportRecord.dir), dirname(dir)))?.dir;
  return formerDir && !isSamePath(formerDir, dir) && isFolder(formerDir) ? formerDir : null;
}

/** Folder of the montage caches, one subfolder per session. */
export function getMontageCacheRoot(): string {
  return join(app.getPath("userData"), "Montage-Zwischenspeicher");
}
