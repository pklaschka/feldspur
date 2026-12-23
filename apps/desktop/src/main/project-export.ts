/**
 * “Alle Einsätze ausgeben…” (export all sessions) in the overview (issue #209):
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
 * Called from `ipc/export.ts`. Where the project folder lies and how its top is written is in
 * `project-export-folder.ts`; the texts of the LIESMICH and the metadata are built by `packages/media`
 * (`project-folder.ts`, `ro-crate.ts`).
 */
import { existsSync, mkdirSync } from "node:fs";
import { rm } from "node:fs/promises";
import { basename, dirname, join } from "node:path";
import type { WebContents } from "electron";
import type { FieldSession, ProjectStore } from "@feldspur/core";
import {
  log,
  getMethodsSummary,
  getProjectFileName,
  README_NAME,
  RO_CRATE_NAME,
  type ProjectFolder,
} from "@feldspur/media";
import {
  IPC,
  type ProjectExportResult,
  type ProjectExportSession,
} from "../shared/api.ts";
import type { ExportChoices, ProjectExportProgress } from "./export-choices.ts";
import { beginBatch, runExport } from "./export.ts";
import { getExportSettings } from "./export-settings.ts";
import { isSamePath } from "./export-folder.ts";
import { hasProjectReadme, writeProjectFolderTop, type ProjectFolderTopOptions } from "./project-export-folder.ts";
import { defineErrors, type ErrorsOf, state, toFeldspurError, toWire } from "@feldspur/core/errors";

const E = defineErrors("main/project-export", {
  foreignReadme: state<{ dir: string; name: string }>(),
  projectFileInFolder: state(),
  sessionChangedDuringExport: state(),
});
/** Errors from this module; their texts live in `apps/desktop/src/renderer/errors/texts/`. */
export type ProjectExportErrors = ErrorsOf<typeof E>;

/** What `runProjectExport` is given besides the export choices: the software line and the sessions to accept. */
type ProjectExportOptions = ProjectFolderTopOptions & {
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
 * export, and notes in `sessionOutcome` how that ended.
 *
 * @param reportStart Called right before the session is actually exported, for the progress in the UI.
 */
async function exportSessionIntoProjectFolder(
  store: ProjectStore,
  webContents: WebContents,
  sessionOutcome: ProjectExportSession,
  dir: string,
  options: ProjectExportOptions,
  reportStart: () => void,
): Promise<void> {
  const exportBefore = getExportInFolder(store, sessionOutcome.sessionId, dir, options);
  if (exportBefore.methodsSummary.output.durationMs <= 0) {
    sessionOutcome.outcome = "empty";
    return;
  }
  if (exportBefore.isCurrent) {
    sessionOutcome.outcome = "unchanged";
    sessionOutcome.folder = basename(exportBefore.lastExport!.dir);
    return;
  }
  reportStart();
  try {
    const runResult = await runExport(store, webContents, sessionOutcome.sessionId, dir, {
      ...options,
      acceptOriginals: options.accept?.includes(sessionOutcome.sessionId) === true,
      projectFile: false,
    });
    if ("cancelled" in runResult) sessionOutcome.outcome = "cancelled";
    else if ("originals" in runResult) {
      sessionOutcome.outcome = "held";
      sessionOutcome.blocking = runResult.originals.blocking.length > 0;
      sessionOutcome.originalsCheckCounts = {
        blockingCount: runResult.originals.blocking.length,
        warningCount: runResult.originals.warnings.length,
      };
    } else {
      sessionOutcome.outcome = "written";
      sessionOutcome.folder = basename(runResult.dir);
    }
  } catch (error) {
    sessionOutcome.outcome = "failed";
    sessionOutcome.error = toWire(toFeldspurError(error, "main/project-export"));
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
  sessionOutcomes: readonly ProjectExportSession[],
  dir: string,
  options: ExportChoices,
): { sessionsInFolder: ProjectFolder["sessions"]; unfinishedCount: number } {
  const sessionsInFolder: ProjectFolder["sessions"] = [];
  let unfinishedCount = 0;
  for (const sessionOutcome of sessionOutcomes) {
    if (sessionOutcome.outcome === "empty") continue;
    const exportNow = getExportInFolder(store, sessionOutcome.sessionId, dir, options);
    if (!exportNow.isCurrent || !exportNow.lastExport) {
      unfinishedCount++;
      if (sessionOutcome.outcome === "written" || sessionOutcome.outcome === "unchanged") {
        sessionOutcome.outcome = "failed";
        sessionOutcome.error = toWire(E.sessionChangedDuringExport());
      }
      continue;
    }
    sessionsInFolder.push({
      folder: basename(exportNow.lastExport.dir),
      numbers: exportNow.methodsSummary,
      place: sessionById.get(sessionOutcome.sessionId)?.place ?? "",
      marks: exportNow.methodsSummary.marks,
      exportedAt: exportNow.lastExport.exportedAt,
      files: exportNow.lastExport.files,
    });
  }
  return { sessionsInFolder, unfinishedCount };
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
    const sessionOutcomes: ProjectExportSession[] = [];
    for (const [index, session] of chosenSessions.entries()) {
      const sessionOutcome: ProjectExportSession = {
        sessionId: session.id,
        title: session.title,
        plainDateString: session.date,
        outcome: "pending",
      };
      sessionOutcomes.push(sessionOutcome);
      if (batch.aborted()) continue;
      await exportSessionIntoProjectFolder(store, webContents, sessionOutcome, dir, options, () =>
        sendProgress({ index, total: chosenSessions.length, sessionId: session.id }),
      );
    }
    sendProgress({ index: chosenSessions.length, total: chosenSessions.length, sessionId: null });
    const { sessionsInFolder, unfinishedCount } = getSessionsInFolder(
      store,
      sessionById,
      sessionOutcomes,
      dir,
      options,
    );
    const complete = sessionsInFolder.length > 0 && unfinishedCount === 0 && !batch.aborted();
    const files = complete ? await writeProjectFolderTop(store, dir, sessionsInFolder, options) : [];
    return { dir, sessions: sessionOutcomes, complete, files, cancelled: batch.aborted() };
  } finally {
    batch.end();
  }
}
