/**
 * The export folder as the shared folder of all sessions: its top with the LIESMICH (readme) across all sessions, the
 * metadata (RO-Crate) and, with the originals, the copy of the project file. An export of all sessions
 * (`project-export.ts`) writes this top; the export of a single session (`export.ts`) into the same folder keeps it
 * honest: it never creates one, but renews the one that is there, or takes it away when it no longer holds. The session
 * folders themselves are written by `export.ts`.
 *
 * The person chose this folder, so other things may lie in it. Feldspur recognises its own top by the LIESMICH and
 * touches nothing that the LIESMICH does not speak for.
 */
import { existsSync, readFileSync, rmSync } from "node:fs";
import { writeFile } from "node:fs/promises";
import { basename, dirname, join } from "node:path";
import type { ExportSettings, FieldSession, ProjectStore } from "@feldspur/core";
import {
  escapeHtml,
  log,
  PROJECT_README_MARK,
  getExportSessionIds,
  getMethodsSummary,
  getMontageFormat,
  isSamePath,
  getProjectDataset,
  getProjectFileName,
  formatProjectReadmeHtml,
  createProjectRoCrateJson,
  README_NAME,
  RO_CRATE_NAME,
  toFriendlyWriteError,
  writeViaPartFile,
  type ProjectFolder,
} from "@feldspur/media";
import { getNowIso } from "@feldspur/core/time";
import { getExportSettings } from "./export-settings.ts";

/**
 * What the top of the export folder is written from: the project's defaults and the software for LIESMICH and metadata.
 */
export interface ProjectFolderTopOptions {
  settings: ExportSettings;
  /** Line about the software (version, DOI) for the LIESMICH (readme). */
  software?: string;
  /** Feldspur with version and address for the metadata (RO-Crate). */
  softwareRef?: { version: string; url: string };
}

/** The shared LIESMICH in `dir`; null if there is none, or one that Feldspur did not write for all sessions. */
function findProjectReadmeHtml(dir: string): string | null {
  try {
    const html = readFileSync(join(dir, README_NAME), "utf8");
    return html.slice(0, 2000).includes(PROJECT_README_MARK) ? html : null;
  } catch {
    return null;
  }
}

/** Does `dir` contain the LIESMICH (readme) of an export of all sessions? */
export const hasProjectReadme = (dir: string): boolean => findProjectReadmeHtml(dir) !== null;

/**
 * Whether a shared LIESMICH says that the file next to it (metadata, copy of the project file) comes from the same
 * export. Without that it is the person's own, whatever its name.
 */
const namesFile = (readmeHtml: string | null, fileName: string) =>
  readmeHtml !== null && readmeHtml.includes(`<code>${escapeHtml(fileName)}</code>`);

/** Whether a shared LIESMICH names one of these session folders, as a link or as plain text. */
const namesSessionFolder = (readmeHtml: string, folderNames: readonly string[]) =>
  folderNames.some((folderName) => readmeHtml.includes(`>${escapeHtml(folderName)}/<`));

/** A session folder in a shared LIESMICH, as a link or as plain text; the number is one Feldspur added (#230). */
const SESSION_FOLDER_IN_README = />(?<baseName>[^<>/]+?)(?<number> \(\d+\))?\/</g;

/**
 * Whether the shared LIESMICH in `dir` belongs to another project: its session folders hold exports, but none of a
 * session of this one. A copy of a project file has the same sessions and counts as the same project, and so does an
 * export up to v0.5.0, which does not say what session it comes from.
 */
export function isTopOfOtherProject(store: ProjectStore, dir: string): boolean {
  const readmeHtml = findProjectReadmeHtml(dir);
  if (readmeHtml === null) return false;
  const exportedSessionIds = [...readmeHtml.matchAll(SESSION_FOLDER_IN_README)].flatMap(({ groups }) => {
    const baseName = groups!.baseName!;
    return [...getExportSessionIds(join(dir, `${baseName}${groups!.number ?? ""}`), baseName)];
  });
  const ownSessionIds = new Set<string>(store.listSessions().map((session) => session.id));
  return exportedSessionIds.length > 0 && !exportedSessionIds.some((sessionId) => ownSessionIds.has(sessionId));
}

/**
 * What an export of all sessions would write at the top of `dir` but must not, because a file of that name lies there
 * that did not come from one: the person's own LIESMICH, metadata or copy of the project file.
 *
 * @returns The name of the first such file; null if the top is free or Feldspur's own.
 */
export function findForeignTopFile(store: ProjectStore, dir: string, settings: ExportSettings): string | null {
  const readmeHtml = findProjectReadmeHtml(dir);
  if (readmeHtml === null && existsSync(join(dir, README_NAME))) return README_NAME;
  const fileNamesNextToReadme = [
    ...(settings.roCrate ? [RO_CRATE_NAME] : []),
    ...(settings.originals ? [getProjectFileName(store)] : []),
  ];
  const isForeignFile = (fileName: string) => !namesFile(readmeHtml, fileName) && existsSync(join(dir, fileName));
  return fileNamesNextToReadme.find(isForeignFile) ?? null;
}

/**
 * Takes the top of an earlier export of all sessions out of the folder, because from now on the folder changes and it
 * no longer holds. Without such a top nothing happens; other files stay. The LIESMICH goes last: it is what tells that
 * the others are Feldspur's own.
 */
export function removeProjectFolderTop(store: ProjectStore, dir: string): void {
  const readmeHtml = findProjectReadmeHtml(dir);
  if (readmeHtml === null) return;
  const projectFileName = getProjectFileName(store);
  const projectFilePath = join(dir, projectFileName);
  try {
    if (namesFile(readmeHtml, projectFileName) && !isSamePath(projectFilePath, store.path))
      rmSync(projectFilePath, { force: true });
    if (namesFile(readmeHtml, RO_CRATE_NAME)) rmSync(join(dir, RO_CRATE_NAME), { force: true });
    rmSync(join(dir, README_NAME), { force: true });
  } catch (error) {
    throw toFriendlyWriteError(error, dir);
  }
}

/** The state of a session's last export, if it lies in the export folder. */
interface ExportInFolder {
  /** Key figures of the session with the settings of the next export. */
  methodsSummary: ReturnType<typeof getMethodsSummary>;
  /** The session as the shared LIESMICH describes it; null if its last export is not in the folder or not current. */
  sessionInFolder: ProjectFolder["sessions"][number] | null;
}

/** Whether a session's last export lies in `dir` and matches the session and the settings as they are now. */
export function getExportInFolder(
  store: ProjectStore,
  session: FieldSession,
  dir: string,
  settings: ExportSettings,
): ExportInFolder {
  const lastExport = store.getExportRecord(session.id);
  const methodsSummary = getMethodsSummary(store, session.id, getExportSettings(store, session.id, settings));
  const isCurrent =
    lastExport !== null && isSamePath(dirname(lastExport.dir), dir) && methodsSummary.exported === "current";
  return {
    methodsSummary,
    sessionInFolder: isCurrent
      ? {
          folder: basename(lastExport.dir),
          numbers: methodsSummary,
          place: session.place ?? "",
          marks: methodsSummary.marks,
          exportedAt: lastExport.exportedAt,
          files: lastExport.files,
          montageFormat: getMontageFormat(lastExport.options),
        }
      : null,
  };
}

/** The sessions whose last export lies in `dir`, whatever state it is in. */
const getSessionsExportedInto = (store: ProjectStore, dir: string): FieldSession[] =>
  store.listSessions().filter((session) => {
    const lastExportDir = store.getExportRecord(session.id)?.dir;
    return lastExportDir !== undefined && isSamePath(dirname(lastExportDir), dir);
  });

/** Folders of other sessions from earlier runs: they stay, and the LIESMICH names them without describing them. */
function getOtherSessionFolders(
  store: ProjectStore,
  dir: string,
  sessionsInFolder: ProjectFolder["sessions"],
): string[] {
  const folderNames = new Set(sessionsInFolder.map((exportedSession) => exportedSession.folder.toLowerCase()));
  return store
    .listSessions()
    .flatMap((session) => {
      const lastExportDir = store.getExportRecord(session.id)?.dir;
      return lastExportDir &&
        isSamePath(dirname(lastExportDir), dir) &&
        existsSync(lastExportDir) &&
        !folderNames.has(basename(lastExportDir).toLowerCase())
        ? [basename(lastExportDir)]
        : [];
    })
    .sort();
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
  dir: string,
  sessionsInFolder: ProjectFolder["sessions"],
  { settings, software, softwareRef }: ProjectFolderTopOptions,
): Promise<string[]> {
  const projectFileName = getProjectFileName(store);
  const usedPersonIds = new Set(
    store.listSessions().flatMap((session) => store.listDevices(session.id).map((device) => device.personId)),
  );
  const projectFolder: ProjectFolder = {
    name: store.getMeta("name") || "Projekt",
    dataset: getProjectDataset(store),
    researchers: store.listPersons().flatMap((person) => (usedPersonIds.has(person.id) ? [person.name] : [])),
    sessions: sessionsInFolder,
    roCrate: settings.roCrate,
    software,
    others: getOtherSessionFolders(store, dir, sessionsInFolder),
    ...(settings.originals ? { projectFile: projectFileName } : {}),
  };
  try {
    const writtenFiles = [README_NAME];
    const readmeHtml = formatProjectReadmeHtml(projectFolder);
    await writeViaPartFile(join(dir, README_NAME), (partPath) => writeFile(partPath, readmeHtml, "utf8"));
    if (projectFolder.roCrate) {
      const roCrateJson = createProjectRoCrateJson(projectFolder, { exportedAt: getNowIso(), software: softwareRef });
      await writeViaPartFile(join(dir, RO_CRATE_NAME), (partPath) => writeFile(partPath, roCrateJson, "utf8"));
      writtenFiles.push(RO_CRATE_NAME);
    }
    if (settings.originals) {
      // A self-consistent copy (VACUUM INTO) with the state the session folders show.
      await writeViaPartFile(join(dir, projectFileName), async (partPath) => store.backupTo(partPath));
      writtenFiles.push(projectFileName);
    }
    log("export", `project folder done: ${sessionsInFolder.length} sessions, ${writtenFiles.join(", ")}`);
    return writtenFiles;
  } catch (error) {
    throw toFriendlyWriteError(error, dir);
  }
}

/**
 * Keeps the shared top of the export folder honest while a single session is exported into it.
 *
 * Only a top that speaks for this project counts: two projects may share an export folder, and the LIESMICH of the
 * other one stays as it is.
 */
export function createProjectFolderTopGuard(store: ProjectStore, dir: string, options: ProjectFolderTopOptions) {
  let hadTop = false;
  return {
    /** Before the first file changes: takes the top away, if there is one. */
    removeOutdatedTop: (sessionExportDir: string): void => {
      const readmeHtml = findProjectReadmeHtml(dir);
      const ownFolderNames = [
        basename(sessionExportDir),
        ...getSessionsExportedInto(store, dir).map((session) => basename(store.getExportRecord(session.id)!.dir)),
      ];
      if (readmeHtml === null || !namesSessionFolder(readmeHtml, ownFolderNames)) return;
      if (isTopOfOtherProject(store, dir)) return;
      hadTop = true;
      removeProjectFolderTop(store, dir);
      log("export", `shared readme taken out of ${dir}: a session in it is exported anew`);
    },
    /**
     * After the export: writes the top anew if there was one and every session in the folder is current. What goes
     * wrong here does not make the session's export fail; the folder then has no shared LIESMICH, like after an export
     * of all sessions that did not finish.
     */
    restoreTop: async (): Promise<void> => {
      if (!hadTop) return;
      try {
        const sessionsInFolder = getSessionsExportedInto(store, dir).map(
          (session) => getExportInFolder(store, session, dir, options.settings).sessionInFolder,
        );
        if (sessionsInFolder.some((sessionInFolder) => sessionInFolder === null)) return;
        const foreignFile = findForeignTopFile(store, dir, options.settings);
        if (foreignFile) return log("export", `shared readme not written: ${foreignFile} is not from Feldspur`);
        await writeProjectFolderTop(
          store,
          dir,
          sessionsInFolder.filter((sessionInFolder) => sessionInFolder !== null),
          options,
        );
      } catch (error) {
        log("export", `shared readme not written: ${error instanceof Error ? error.message : String(error)}`);
      }
    },
  };
}
