/**
 * Where exports are written: the project's export folder and how it stands, the folder of a session's export inside
 * it, and the montage caches. Used by the export of a session (`session-export.ts`), of all sessions
 * (`project-export.ts`) and what the UI shows before one (`session-export-overview.ts`, `project-export-overview.ts`).
 */
import { accessSync, constants, existsSync, readdirSync, statSync } from "node:fs";
import { dirname, join } from "node:path";
import { app } from "electron";
import type { ExportRecord, ProjectStore } from "@feldspur/core";
import {
  FILE_NAME_BY_EXPORT_FILE_KIND,
  getExportSessionIds,
  getFileStampText,
  isSamePath,
  toPathKey,
} from "@feldspur/media";
import type { ExportFolderReadiness } from "../../shared/api/index.ts";

/** A folder a session could be exported into. */
interface SessionFolder {
  folder: string;
  /** Common name prefix of the export's files. */
  baseName: string;
  sessionId: string;
}

/** What the system puts into folders by itself; does not make a folder someone's own. */
const SYSTEM_FILE_NAME = /^(?:\..*|Thumbs\.db|desktop\.ini)$/i;

/** Whether `path` is a folder; false also if it cannot be looked at. */
export function isFolder(path: string): boolean {
  try {
    return statSync(path).isDirectory();
  } catch {
    return false;
  }
}

/** How a folder to export into stands; an export never creates it (`requireExportFolder` in `packages/media`). */
export function getExportFolderReadiness(exportFolder: string | null): ExportFolderReadiness {
  if (!exportFolder) return "notChosen";
  if (!isFolder(exportFolder)) return "missing";
  return isWritable(exportFolder) ? "ready" : "notWritable";
}

/**
 * Export folder inside the chosen folder `targetExportFolder`: `<baseName>`, unless an export of another session or a
 * folder of the person's own has that name. Then `<baseName> (2)`, `<baseName> (3)` …: the first folder that is free
 * (#230). Sessions of this project with the same date and title already differ in `baseName` (`getBaseName`). If this
 * session has already exported into one of these folders and the export is still there, it stays there even if a lower
 * one has become free.
 */
export function getSessionExportFolder(
  store: ProjectStore,
  sessionId: string,
  targetExportFolder: string,
  baseName: string,
): string {
  const takenPathKeys = new Set<string>();
  for (const otherSession of store.listSessions()) {
    if (otherSession.id === sessionId) continue;
    for (const { folder } of store.listExportRecords(otherSession.id)) takenPathKeys.add(toPathKey(folder));
  }
  const basePathKey = toPathKey(join(targetExportFolder, baseName));
  const ownExportRecords = store.listExportRecords(sessionId);
  const ownExport = ownExportRecords.find((exportRecord) => {
    const { folder } = exportRecord;
    const pathKey = toPathKey(folder);
    const isNamedLikeSession =
      pathKey.startsWith(basePathKey) && /^(?: \(\d+\))?$/.test(pathKey.slice(basePathKey.length));
    return (
      isNamedLikeSession &&
      !takenPathKeys.has(pathKey) &&
      isExportStillThere(exportRecord, { folder, baseName, sessionId })
    );
  });
  if (ownExport) return ownExport.folder;
  for (let attempt = 1; ; attempt++) {
    const newFolder = join(targetExportFolder, attempt === 1 ? baseName : `${baseName} (${attempt})`);
    // As the session's record spells the folder, if it has one: the record goes on under that spelling
    // (`createExportRecordSaver`), and where upper and lower case differ (Linux) another spelling is another folder.
    const folder =
      ownExportRecords.find((exportRecord) => isSamePath(exportRecord.folder, newFolder))?.folder ?? newFolder;
    if (!takenPathKeys.has(toPathKey(folder)) && !isForeignFolder({ folder, baseName, sessionId })) return folder;
  }
}

/**
 * The session's export in an export folder: the one in the folder where the next one goes, otherwise the newest in
 * another subfolder (the session was renamed since).
 *
 * @param options.getSessionExportFolder Where the next export goes; only asked if the session has several exports
 * there.
 * @returns null if none of the session's exports lies in the export folder.
 */
export function findExportRecordInFolder(
  store: ProjectStore,
  sessionId: string,
  options: { exportFolder: string; getSessionExportFolder: () => string },
): ExportRecord | null {
  const recordsInFolder = store
    .listExportRecords(sessionId)
    .filter((exportRecord) => isSamePath(dirname(exportRecord.folder), options.exportFolder));
  if (recordsInFolder.length <= 1) return recordsInFolder[0] ?? null;
  const sessionExportFolder = options.getSessionExportFolder();
  return recordsInFolder.find(({ folder }) => isSamePath(folder, sessionExportFolder)) ?? recordsInFolder[0]!;
}

/**
 * The folder of a session's last export, if an export into `folder` leaves it behind next to it. Ask before the export
 * writes: from then on its own record is the newest.
 *
 * @returns null if the last finished export into this export folder lies in `folder` itself, or if there was none.
 */
export function findFormerSessionExportFolder(store: ProjectStore, sessionId: string, folder: string): string | null {
  const formerFolder = store
    .listExportRecords(sessionId)
    .find(
      (exportRecord) => !exportRecord.isIncomplete && isSamePath(dirname(exportRecord.folder), dirname(folder)),
    )?.folder;
  return formerFolder && !isSamePath(formerFolder, folder) && isFolder(formerFolder) ? formerFolder : null;
}

/** Folder of the montage caches, one subfolder per session. */
export function getMontageCacheRoot(): string {
  return join(app.getPath("userData"), "Montage-Zwischenspeicher");
}

/** Whether Feldspur may write into a folder, as far as the system says so beforehand. */
function isWritable(folder: string): boolean {
  try {
    accessSync(folder, constants.W_OK);
    return true;
  } catch {
    return false;
  }
}

/**
 * Whether what lies in the folder of one of the session's own records is still that export. The record outlives the
 * folder: the person may have deleted it and put one of their own in its place, or another drive has the same path.
 * One file of the export is enough, by its name or untouched since; an export that did not finish may have left none
 * that the record names.
 */
function isExportStillThere({ folder, files, fileStamps, isIncomplete }: ExportRecord, sessionFolder: SessionFolder) {
  if (isOfOtherSession(sessionFolder)) return false;
  if (isIncomplete || !isForeignFolder(sessionFolder)) return true;
  return files.some((fileName) => {
    const path = join(folder, fileName);
    if (!existsSync(path)) return false;
    return fileName.startsWith(sessionFolder.baseName) || getFileStampText(path) === fileStamps[fileName];
  });
}

/**
 * Whether the export in a folder says that it comes from another session (`getExportSessionIds`): one of another
 * project with the same date and title, for example of a colleague on a shared network drive.
 */
function isOfOtherSession({ folder, baseName, sessionId }: SessionFolder): boolean {
  return [...getExportSessionIds(folder, baseName)].some((exportedSessionId) => exportedSessionId !== sessionId);
}

/**
 * Whether something lies in a folder that no export of this session made: a folder like “2026-09-14_Wochenmarkt” is
 * easily one the person created, with their own files in it. An empty one is free. An export says itself which session
 * it comes from; one from up to v0.5.0 does not and counts as this session's by the names of its document variables or
 * companion log.
 */
function isForeignFolder(sessionFolder: SessionFolder): boolean {
  const { folder, baseName } = sessionFolder;
  let fileNames: string[];
  try {
    fileNames = readdirSync(folder).filter((fileName) => !SYSTEM_FILE_NAME.test(fileName));
  } catch (error) {
    return (error as NodeJS.ErrnoException).code !== "ENOENT";
  }
  if (!fileNames.length) return false;
  const pathKeysInFolder = new Set(fileNames.map((fileName) => toPathKey(join(folder, fileName))));
  const isExport = [
    FILE_NAME_BY_EXPORT_FILE_KIND.documentVariables(baseName),
    FILE_NAME_BY_EXPORT_FILE_KIND.companionLog(baseName),
  ].some((fileName) => pathKeysInFolder.has(toPathKey(join(folder, fileName))));
  return !isExport || isOfOtherSession(sessionFolder);
}
