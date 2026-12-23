/**
 * The project folder of “Alle Einsätze ausgeben…” (export all sessions, `project-export.ts`) itself: where it lies,
 * how it is recognised by its LIESMICH (readme), and its top with the LIESMICH across all sessions, the metadata
 * (RO-Crate) and, with the originals, the copy of the project file. The session folders inside it are written by the
 * “Ausgeben” (export) step (`export.ts`).
 */
import { existsSync, readFileSync } from "node:fs";
import { writeFile } from "node:fs/promises";
import { basename, dirname, join } from "node:path";
import type { ProjectStore } from "@feldspur/core";
import {
  log,
  PROJECT_README_MARK,
  getProjectDataset,
  getProjectFileName,
  formatProjectReadmeHtml,
  createProjectRoCrateJson,
  README_NAME,
  RO_CRATE_NAME,
  toSafeName,
  type ProjectFolder,
} from "@feldspur/media";
import type { ExportChoices } from "./export-choices.ts";
import { getNowIso } from "@feldspur/core/time";
import { isSamePath } from "./export-folder.ts";

/** What the top of the project folder needs besides the export choices: the software line for LIESMICH and metadata. */
export type ProjectFolderTopOptions = ExportChoices & {
  software?: string;
  softwareRef?: { version: string; url: string };
};

/** Does `dir` contain the LIESMICH (readme) of a Feldspur project folder? */
export function hasProjectReadme(dir: string): boolean {
  try {
    return readFileSync(join(dir, README_NAME), "utf8").slice(0, 2000).includes(PROJECT_README_MARK);
  } catch {
    return false;
  }
}

/** Name of the project folder: the project's name without characters that cause trouble in file names. */
function getProjectFolderName(store: ProjectStore): string {
  return toSafeName(store.getMeta("name") || "") || "Projekt";
}

/**
 * The project folder for a chosen folder: whoever chooses the project folder itself (it already has a Feldspur
 * LIESMICH) stays in it; otherwise it is created inside under the project's name, the same way the “Ausgeben” (export)
 * step creates a session's folder.
 */
export function resolveProjectDir(store: ProjectStore, chosen: string): string {
  return hasProjectReadme(chosen) ? chosen : join(chosen, getProjectFolderName(store));
}

/**
 * Default for the folder dialog: the folder containing the last project folder. Recognised by the sessions' exports:
 * their shared folder has a project folder LIESMICH.
 */
export function findFolderContainingLastProjectFolder(store: ProjectStore): string | undefined {
  for (const session of store.listSessions()) {
    const sessionDir = store.getExportRecord(session.id)?.dir;
    const projectDir = sessionDir ? dirname(sessionDir) : undefined;
    if (projectDir && hasProjectReadme(projectDir) && existsSync(dirname(projectDir))) return dirname(projectDir);
  }
  return undefined;
}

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
 * Writes the top of the project folder once every chosen session lies in it: with the originals a copy of the project
 * file, then the LIESMICH and on request the metadata (RO-Crate).
 *
 * @returns The names of the files written.
 */
export async function writeProjectFolderTop(
  store: ProjectStore,
  dir: string,
  sessionsInFolder: ProjectFolder["sessions"],
  options: ProjectFolderTopOptions,
): Promise<string[]> {
  const writtenFiles: string[] = [];
  const projectFile = getProjectFileName(store);
  if (options.originals === true) {
    // A self-consistent copy (VACUUM INTO) with the state the session folders show.
    store.backupTo(join(dir, projectFile));
    writtenFiles.push(projectFile);
  }
  const usedPersonIds = new Set(
    store.listSessions().flatMap((session) => store.listDevices(session.id).map((device) => device.personId)),
  );
  const projectFolder: ProjectFolder = {
    name: store.getMeta("name") || "Projekt",
    dataset: getProjectDataset(store),
    researchers: store.listPersons().flatMap((person) => (usedPersonIds.has(person.id) ? [person.name] : [])),
    sessions: sessionsInFolder,
    roCrate: options.roCrate === true,
    software: options.software,
    others: getOtherSessionFolders(store, dir, sessionsInFolder),
    ...(options.originals === true ? { projectFile } : {}),
  };
  await writeFile(join(dir, README_NAME), formatProjectReadmeHtml(projectFolder), "utf8");
  writtenFiles.push(README_NAME);
  if (projectFolder.roCrate) {
    await writeFile(
      join(dir, RO_CRATE_NAME),
      createProjectRoCrateJson(projectFolder, { exportedAt: getNowIso(), software: options.softwareRef }),
      "utf8",
    );
    writtenFiles.push(RO_CRATE_NAME);
  }
  log("export", `project folder done: ${sessionsInFolder.length} sessions, ${writtenFiles.join(", ")}`);
  return writtenFiles;
}
