/**
 * The export folder as the shared folder of all sessions: its top with the LIESMICH (readme) across all sessions, the
 * metadata (RO-Crate) and, with the originals, the copy of the project file. An export of all sessions
 * (`project-export.ts`) writes this top; the export of a single session (`session-export.ts`) into the same folder
 * keeps it honest: it never creates one, but renews the one that is there, or takes it away when it no longer holds.
 * The session folders themselves are written by `session-export.ts`.
 *
 * The person chose this folder, so other things may lie in it. Feldspur recognises its own top by the LIESMICH and
 * touches nothing that the LIESMICH does not speak for.
 */
import { existsSync, readFileSync, rmSync, statSync } from "node:fs";
import { writeFile } from "node:fs/promises";
import { basename, join } from "node:path";
import type { ExportRecord, ExportSettings, FieldSession, ProjectStore } from "@feldspur/core";
import {
  escapeHtml,
  log,
  PROJECT_README_MARK,
  getExportSessionIds,
  getMontageFormat,
  isSameFile,
  getProjectDataset,
  getProjectFileName,
  formatProjectReadmeHtml,
  createProjectRoCrateJson,
  README_NAME,
  RO_CRATE_NAME,
  toFriendlyWriteError,
  writeViaPartFile,
  type MethodsSessionSummary,
  type ProjectFolder,
} from "@feldspur/media";
import { getNowIso } from "@feldspur/core/time";
import { findLastExportRecord, getSessionExportSummary } from "../export-settings.ts";

/**
 * What the top of the export folder is written from: the project's defaults and the software for LIESMICH and metadata.
 */
export interface ProjectFolderTopOptions {
  exportSettings: ExportSettings;
  /** Line about the software (version, DOI) for the LIESMICH (readme). */
  software?: string;
  /** Feldspur with version and address for the metadata (RO-Crate). */
  softwareRef?: { version: string; url: string };
}

/** The state of a session's last export, if it lies in the export folder. */
interface ExportInFolder {
  /** Key figures of the session with the settings of the next export. */
  methodsSummary: MethodsSessionSummary;
  /** The session as the shared LIESMICH describes it; null if its last export is not in the folder or not current. */
  sessionInFolder: ProjectFolder["sessions"][number] | null;
}

/** A session folder in a shared LIESMICH, as a link or as plain text; the number is one Feldspur added (#230). */
const SESSION_FOLDER_IN_README = />(?<baseName>[^<>/]+?)(?<number> \(\d+\))?\/</g;

/** Does `folder` contain the LIESMICH (readme) of an export of all sessions? */
export function hasProjectReadme(folder: string): boolean {
  return findProjectReadmeHtml(folder) !== null;
}

/**
 * Whether the shared LIESMICH in `folder` belongs to another project: its session folders hold exports, but none of a
 * session of this one. A copy of a project file has the same sessions and counts as the same project, and so does an
 * export up to v0.5.0, which does not say what session it comes from.
 */
export function isTopOfOtherProject(store: ProjectStore, folder: string): boolean {
  const readmeHtml = findProjectReadmeHtml(folder);
  if (readmeHtml === null) return false;
  const exportedSessionIds = [...readmeHtml.matchAll(SESSION_FOLDER_IN_README)].flatMap(({ groups }) => {
    const baseName = groups!.baseName!;
    return [...getExportSessionIds(join(folder, `${baseName}${groups!.number ?? ""}`), baseName)];
  });
  const ownSessionIds = new Set<string>(store.listSessions().map((session) => session.id));
  return exportedSessionIds.length > 0 && !exportedSessionIds.some((sessionId) => ownSessionIds.has(sessionId));
}

/**
 * What an export of all sessions would write at the top of `folder` but must not, because a file of that name lies
 * there that did not come from one: the person's own LIESMICH, metadata or copy of the project file.
 *
 * @returns The name of the first such file; null if the top is free or Feldspur's own.
 */
export function findForeignTopFile(store: ProjectStore, folder: string, settings: ExportSettings): string | null {
  const readmeHtml = findProjectReadmeHtml(folder);
  if (readmeHtml === null && existsSync(join(folder, README_NAME))) return README_NAME;
  const fileNamesNextToReadme = [
    ...(settings.roCrate ? [RO_CRATE_NAME] : []),
    ...(settings.originals ? [getProjectFileName(store)] : []),
  ];
  const isForeignFile = (fileName: string) => !namesFile(readmeHtml, fileName) && existsSync(join(folder, fileName));
  return fileNamesNextToReadme.find(isForeignFile) ?? null;
}

/**
 * Takes the top of an earlier export of all sessions out of the folder, because from now on the folder changes and it
 * no longer holds. Without such a top nothing happens; other files stay, and so does the open project file, also if
 * the folder is reached via a link. The LIESMICH goes last: it is what tells that the others are Feldspur's own.
 */
export function removeProjectFolderTop(store: ProjectStore, folder: string): void {
  const readmeHtml = findProjectReadmeHtml(folder);
  if (readmeHtml === null) return;
  const projectFileName = getProjectFileName(store);
  const projectFilePath = join(folder, projectFileName);
  try {
    if (namesFile(readmeHtml, projectFileName) && !isSameFile(projectFilePath, store.path))
      rmSync(projectFilePath, { force: true });
    if (namesFile(readmeHtml, RO_CRATE_NAME)) rmSync(join(folder, RO_CRATE_NAME), { force: true });
    rmSync(join(folder, README_NAME), { force: true });
  } catch (error) {
    throw toFriendlyWriteError(error, folder);
  }
}

/** Whether a session's last export lies in `folder` and matches the session and the settings as they are now. */
export function getExportInFolder(
  store: ProjectStore,
  session: FieldSession,
  folder: string,
  settings: ExportSettings,
): ExportInFolder {
  const { methodsSummary, lastExport } = getSessionExportSummary(store, session.id, {
    ...settings,
    exportFolder: folder,
  });
  const isCurrent = lastExport !== null && methodsSummary.exported === "current";
  return {
    methodsSummary,
    sessionInFolder: isCurrent
      ? {
          folder: basename(lastExport.folder),
          methodsNumbers: methodsSummary,
          place: session.place ?? "",
          marks: methodsSummary.marks,
          exportedAt: lastExport.exportedAt,
          files: lastExport.files,
          fileStamps: lastExport.fileStamps,
          montageFormat: getMontageFormat(lastExport.exportSettings),
        }
      : null,
  };
}

/**
 * Writes the top of the export folder once every session it describes lies in it: the LIESMICH, on request the metadata
 * (RO-Crate), and with the originals a copy of the project file. The LIESMICH comes first, because it is what tells
 * later that the others are Feldspur's own.
 *
 * @returns The names of the files written.
 */
export async function writeProjectFolderTop(
  store: ProjectStore,
  folder: string,
  sessionsInFolder: ProjectFolder["sessions"],
  { exportSettings, software, softwareRef }: ProjectFolderTopOptions,
): Promise<string[]> {
  const projectFileName = getProjectFileName(store);
  const usedPersonIds = new Set(
    store.listSessions().flatMap((session) => store.listDevices(session.id).map((device) => device.personId)),
  );
  const projectFolder: ProjectFolder = {
    name: store.getMeta("project_name") || "Projekt",
    dataset: getProjectDataset(store),
    researchers: store.listPersons().flatMap((person) => (usedPersonIds.has(person.id) ? [person.name] : [])),
    sessions: sessionsInFolder,
    roCrate: exportSettings.roCrate,
    software,
    others: getOtherSessionFolders(store, folder, exportSettings, sessionsInFolder),
    ...(exportSettings.originals ? { projectFile: projectFileName } : {}),
  };
  try {
    const writtenFiles = [README_NAME];
    const readmeHtml = formatProjectReadmeHtml(projectFolder);
    await writeViaPartFile(join(folder, README_NAME), (partPath) => writeFile(partPath, readmeHtml, "utf8"));
    if (exportSettings.originals) {
      // A self-consistent copy (VACUUM INTO) with the state the session folders show.
      await writeViaPartFile(join(folder, projectFileName), async (partPath) => store.backupTo(partPath));
      writtenFiles.push(projectFileName);
    }
    if (projectFolder.roCrate) {
      // After the files it names with their size.
      const sizes = new Map(writtenFiles.map((fileName) => [fileName, statSync(join(folder, fileName)).size]));
      const roCrateJson = createProjectRoCrateJson(projectFolder, {
        exportedAt: getNowIso(),
        sizes,
        software: softwareRef,
      });
      await writeViaPartFile(join(folder, RO_CRATE_NAME), (partPath) => writeFile(partPath, roCrateJson, "utf8"));
      writtenFiles.push(RO_CRATE_NAME);
    }
    log("export", `project folder done: ${sessionsInFolder.length} sessions, ${writtenFiles.join(", ")}`);
    return writtenFiles;
  } catch (error) {
    throw toFriendlyWriteError(error, folder);
  }
}

/**
 * Keeps the shared top of the export folder honest while a single session is exported into it.
 *
 * Only a top that speaks for this project counts: two projects may share an export folder, and the LIESMICH of the
 * other one stays as it is.
 */
export function createProjectFolderTopGuard(store: ProjectStore, folder: string, options: ProjectFolderTopOptions) {
  let hadTop = false;
  /** Before the first file changes: takes the top away, if there is one. */
  const removeOutdatedTop = (sessionExportFolder: string): void => {
    const readmeHtml = findProjectReadmeHtml(folder);
    const ownFolderNames = [
      basename(sessionExportFolder),
      ...getSessionsExportedInto(store, folder, options.exportSettings).map(({ exportRecord }) =>
        basename(exportRecord.folder),
      ),
    ];
    if (readmeHtml === null || !namesSessionFolder(readmeHtml, ownFolderNames)) return;
    if (isTopOfOtherProject(store, folder)) return;
    hadTop = true;
    removeProjectFolderTop(store, folder);
    log("export", `shared readme taken out of ${folder}: a session in it is exported anew`);
  };
  /**
   * After the export: writes the top anew if there was one and every session in the folder is current. What goes
   * wrong here does not make the session's export fail; the folder then has no shared LIESMICH, like after an export
   * of all sessions that did not finish.
   */
  const restoreTop = async (): Promise<void> => {
    if (!hadTop) return;
    try {
      const sessionsInFolder = getSessionsExportedInto(store, folder, options.exportSettings).map(
        ({ session }) => getExportInFolder(store, session, folder, options.exportSettings).sessionInFolder,
      );
      if (sessionsInFolder.some((sessionInFolder) => sessionInFolder === null)) return;
      const foreignFile = findForeignTopFile(store, folder, options.exportSettings);
      if (foreignFile) return log("export", `shared readme not written: ${foreignFile} is not from Feldspur`);
      await writeProjectFolderTop(
        store,
        folder,
        sessionsInFolder.filter((sessionInFolder) => sessionInFolder !== null),
        options,
      );
    } catch (error) {
      log("export", `shared readme not written: ${error instanceof Error ? error.message : String(error)}`);
    }
  };
  return { removeOutdatedTop, restoreTop };
}

/** The shared LIESMICH in `folder`; null if there is none, or one that Feldspur did not write for all sessions. */
function findProjectReadmeHtml(folder: string): string | null {
  try {
    const html = readFileSync(join(folder, README_NAME), "utf8");
    return html.slice(0, 2000).includes(PROJECT_README_MARK) ? html : null;
  } catch {
    return null;
  }
}

/**
 * Whether a shared LIESMICH says that the file next to it (metadata, copy of the project file) comes from the same
 * export. Without that it is the person's own, whatever its name.
 */
function namesFile(readmeHtml: string | null, fileName: string) {
  return readmeHtml !== null && readmeHtml.includes(`<code>${escapeHtml(fileName)}</code>`);
}

/** Whether a shared LIESMICH names one of these session folders, as a link or as plain text. */
function namesSessionFolder(readmeHtml: string, folderNames: readonly string[]) {
  return folderNames.some((folderName) => readmeHtml.includes(`>${escapeHtml(folderName)}/<`));
}

/** Folders of other sessions from earlier runs: they stay, and the LIESMICH names them without describing them. */
function getOtherSessionFolders(
  store: ProjectStore,
  folder: string,
  settings: ExportSettings,
  sessionsInFolder: ProjectFolder["sessions"],
): string[] {
  const folderNames = new Set(sessionsInFolder.map((exportedSession) => exportedSession.folder.toLowerCase()));
  return getSessionsExportedInto(store, folder, settings)
    .filter(
      ({ exportRecord }) =>
        existsSync(exportRecord.folder) && !folderNames.has(basename(exportRecord.folder).toLowerCase()),
    )
    .map(({ exportRecord }) => basename(exportRecord.folder))
    .sort();
}

/** The sessions with an export in `folder`, whatever state it is in, each with its last one there. */
function getSessionsExportedInto(
  store: ProjectStore,
  folder: string,
  settings: ExportSettings,
): { session: FieldSession; exportRecord: ExportRecord }[] {
  return store.listSessions().flatMap((session) => {
    const exportRecord = findLastExportRecord(store, session.id, { ...settings, exportFolder: folder });
    return exportRecord ? [{ session, exportRecord }] : [];
  });
}
