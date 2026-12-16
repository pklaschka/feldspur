/**
 * “Alle Einsätze ausgeben…” (export all sessions) in the overview (issue #209, stage 7 of the overall concept #202):
 * export the chosen sessions one after another into a shared project folder, one subfolder per session as in the
 * “Ausgeben” (export) step (`runExport` in `export.ts`). On top, a LIESMICH (readme) is written with the tables across
 * all sessions, the field calendar and the list of folders, and on request also the metadata (RO-Crate) for the whole
 * project.
 *
 * Two rules keep the folder honest:
 * - A session whose export in the project folder already matches the current state and settings is not exported again.
 * - The shared LIESMICH exists only if every chosen session lies in the folder in its current state. An older one
 *   disappears at the start; if a session remains open (originals check, error, cancel), it is missing until a further
 *   run has exported everything. So it never describes a state that is not in the folder.
 *
 * Called from `ipc/export.ts`; the texts of the LIESMICH and the metadata are built by `packages/media`
 * (`project-folder.ts`, `ro-crate.ts`).
 */
import { existsSync, mkdirSync, readFileSync } from "node:fs";
import { rm, writeFile } from "node:fs/promises";
import { basename, dirname, join, resolve } from "node:path";
import type { WebContents } from "electron";
import type { FieldSession, ProjectStore } from "@feldspur/core";
import {
  log,
  getMethodsSummary,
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
import {
  IPC,
  type ExportChoices,
  type ProjectExportProgress,
  type ProjectExportResult,
  type ProjectExportSession,
} from "../shared/api.ts";
import { beginBatch, runExport } from "./export.ts";
import { getExportSettings } from "./export-settings.ts";
import { getNowIso } from "@feldspur/core/time";
import { defineErrors, type ErrorsOf, state, toFeldspurError, toWire } from "@feldspur/core/errors";

const E = defineErrors("main/project-export", {
  foreignReadme: state<{ dir: string; name: string }>(),
  projectFileInFolder: state(),
  sessionChangedDuringExport: state(),
});
/** Errors from this module; their texts live in `apps/desktop/src/renderer/errors/texts/`. */
export type ProjectExportErrors = ErrorsOf<typeof E>;

const isSamePath = (pathA: string, pathB: string) => resolve(pathA).toLowerCase() === resolve(pathB).toLowerCase();

/** Does `dir` contain the LIESMICH (readme) of a Feldspur project folder? */
function hasProjectReadme(dir: string): boolean {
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

/** What `runProjectExport` is given besides the export choices: the software line and the sessions to accept. */
type ProjectExportOptions = ExportChoices & {
  software?: string;
  softwareRef?: { version: string; url: string };
  /** Sessions for which findings about the originals are deliberately skipped (“Trotzdem ausgeben”, export anyway). */
  accept?: readonly string[];
};

/** Whether a session's last export lies in the project folder, and whether it matches the current state. */
function getExportInFolder(store: ProjectStore, sessionId: string, dir: string, options: ExportChoices) {
  const lastExport = store.getExportRecord(sessionId);
  const methodsSummary = getMethodsSummary(store, sessionId, getExportSettings(store, sessionId, options));
  const isInFolder = !!lastExport && isSamePath(dirname(lastExport.dir), dir);
  return { lastExport, methodsSummary, isCurrent: isInFolder && methodsSummary.exported === "current" };
}

/**
 * Exports one session into the project folder, unless its export there is current already or it has nothing to
 * export, and notes in `row` how that ended.
 *
 * @param reportStart Called right before the session is actually exported, for the progress in the UI.
 */
async function exportSessionIntoProjectFolder(
  store: ProjectStore,
  webContents: WebContents,
  row: ProjectExportSession,
  dir: string,
  options: ProjectExportOptions,
  reportStart: () => void,
): Promise<void> {
  const exportBefore = getExportInFolder(store, row.sessionId, dir, options);
  if (exportBefore.methodsSummary.output.durationMs <= 0) {
    row.outcome = "empty";
    return;
  }
  if (exportBefore.isCurrent) {
    row.outcome = "unchanged";
    row.folder = basename(exportBefore.lastExport!.dir);
    return;
  }
  reportStart();
  try {
    const runResult = await runExport(store, webContents, row.sessionId, dir, {
      ...options,
      acceptOriginals: options.accept?.includes(row.sessionId) === true,
      projectFile: false,
    });
    if ("cancelled" in runResult) row.outcome = "cancelled";
    else if ("originals" in runResult) {
      row.outcome = "held";
      row.blocking = runResult.originals.blocking.length > 0;
      row.originalsCheckCounts = {
        blockingCount: runResult.originals.blocking.length,
        warningCount: runResult.originals.warnings.length,
      };
    } else {
      row.outcome = "written";
      row.folder = basename(runResult.dir);
    }
  } catch (error) {
    row.outcome = "failed";
    row.error = toWire(toFeldspurError(error, "main/project-export"));
  }
}

/**
 * Checks once more at the end which sessions lie in the folder exactly in their current state: whoever kept working
 * during the run may already have changed a session again. A session written or unchanged before that no longer
 * matches counts as failed.
 *
 * @returns The sessions for the LIESMICH (readme), and how many chosen sessions are not (or no longer) in the folder.
 */
function getSessionsInFolder(
  store: ProjectStore,
  sessionById: ReadonlyMap<string, FieldSession>,
  rows: readonly ProjectExportSession[],
  dir: string,
  options: ExportChoices,
): { sessionsInFolder: ProjectFolder["sessions"]; unfinishedCount: number } {
  const sessionsInFolder: ProjectFolder["sessions"] = [];
  let unfinishedCount = 0;
  for (const row of rows) {
    if (row.outcome === "empty") continue;
    const exportNow = getExportInFolder(store, row.sessionId, dir, options);
    if (!exportNow.isCurrent || !exportNow.lastExport) {
      unfinishedCount++;
      if (row.outcome === "written" || row.outcome === "unchanged") {
        row.outcome = "failed";
        row.error = toWire(E.sessionChangedDuringExport());
      }
      continue;
    }
    sessionsInFolder.push({
      folder: basename(exportNow.lastExport.dir),
      numbers: exportNow.methodsSummary,
      place: sessionById.get(row.sessionId)?.place ?? "",
      marks: exportNow.methodsSummary.marks,
      exportedAt: exportNow.lastExport.exportedAt,
      files: exportNow.lastExport.files,
    });
  }
  return { sessionsInFolder, unfinishedCount };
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
async function writeProjectFolderTop(
  store: ProjectStore,
  dir: string,
  sessionsInFolder: ProjectFolder["sessions"],
  options: ProjectExportOptions,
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

/**
 * Makes the project folder ready: refuses a folder with a foreign LIESMICH and one into which the open project file
 * would be copied over itself, creates it, and removes the old description and the old copy of the project file,
 * because from now on the folder changes and they no longer hold until new ones are written.
 */
async function prepareProjectFolder(store: ProjectStore, dir: string, options: ExportChoices): Promise<void> {
  const readmePath = join(dir, README_NAME);
  if (existsSync(readmePath) && !hasProjectReadme(dir)) throw E.foreignReadme({ dir, name: README_NAME });
  // With the originals, the project file goes once for all sessions into the top of the project folder, not into
  // every session folder: it is the same for all and would otherwise be there ten times for ten sessions.
  const projectPath = join(dir, getProjectFileName(store));
  const projectIsOpen = isSamePath(projectPath, store.path);
  if (options.originals === true && projectIsOpen) throw E.projectFileInFolder();
  mkdirSync(dir, { recursive: true });
  await rm(readmePath, { force: true });
  await rm(join(dir, RO_CRATE_NAME), { force: true });
  if (!projectIsOpen) await rm(projectPath, { force: true });
}

/**
 * Export the sessions `sessionIds` into the project folder `dir` and, if afterwards all of them lie there in their
 * current state, write the shared LIESMICH. `options.accept` names sessions for which findings about the originals are
 * deliberately skipped (“Trotzdem ausgeben”, export anyway).
 */
export async function runProjectExport(
  store: ProjectStore,
  webContents: WebContents,
  sessionIds: readonly string[],
  dir: string,
  options: ProjectExportOptions,
): Promise<ProjectExportResult> {
  const batch = beginBatch();
  try {
    const sessionById = new Map(store.listSessions().map((session) => [session.id, session]));
    const chosenSessions = [...new Set(sessionIds)]
      .flatMap((sessionId) => sessionById.get(sessionId) ?? [])
      .sort((a, b) => a.date.localeCompare(b.date) || a.title.localeCompare(b.title));
    await prepareProjectFolder(store, dir, options);
    log("export", `project folder ${dir}: ${chosenSessions.length} sessions`);
    const sendProgress = (progress: ProjectExportProgress) => {
      if (!webContents.isDestroyed()) webContents.send(IPC.projectExportProgress, progress);
    };
    const rows: ProjectExportSession[] = [];
    for (const [index, session] of chosenSessions.entries()) {
      const row: ProjectExportSession = {
        sessionId: session.id,
        title: session.title,
        plainDateString: session.date,
        outcome: "pending",
      };
      rows.push(row);
      if (batch.aborted()) continue;
      await exportSessionIntoProjectFolder(store, webContents, row, dir, options, () =>
        sendProgress({ index, total: chosenSessions.length, sessionId: session.id }),
      );
    }
    sendProgress({ index: chosenSessions.length, total: chosenSessions.length, sessionId: null });
    const { sessionsInFolder, unfinishedCount } = getSessionsInFolder(store, sessionById, rows, dir, options);
    const complete = sessionsInFolder.length > 0 && unfinishedCount === 0 && !batch.aborted();
    const files = complete ? await writeProjectFolderTop(store, dir, sessionsInFolder, options) : [];
    return { dir, sessions: rows, complete, files, cancelled: batch.aborted() };
  } finally {
    batch.end();
  }
}
