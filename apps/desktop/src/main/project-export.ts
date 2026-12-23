/**
 * “Alle Einsätze ausgeben” (export all sessions) in the overview (issue #209): export the chosen sessions one after
 * another into the export folder, one subfolder per session, exactly as the export of a single session does
 * (`exportSessionInRun` in `export.ts`), all of it as one running export (`export-run.ts`). On top, a LIESMICH (readme)
 * is written with the tables across all sessions, the field calendar and the list of folders, and on request also the
 * metadata (RO-Crate) for the whole project (`project-export-folder.ts`).
 *
 * Two rules keep the folder honest:
 * - A session whose export in the folder already matches the current state and settings is not exported again.
 * - The shared LIESMICH exists only if every chosen session lies in the folder in its current state. An older one
 *   disappears at the start; if a session remains open (originals check, error, cancel), it is missing until a further
 *   run has exported everything. So it never describes a state that is not in the folder.
 */
import { basename, join } from "node:path";
import type { WebContents } from "electron";
import type { ExportSettings, FieldSession, ProjectStore } from "@feldspur/core";
import {
  createSessionTranscript,
  getBaseName,
  getProjectFileName,
  getSessionTranscriptOptions,
  isSamePath,
  log,
  planExportFiles,
  README_NAME,
  requireExportDir,
  type ProjectFolder,
} from "@feldspur/media";
import type { ProjectExportOutcome, ProjectExportSession, SessionExportOutcome } from "../shared/api.ts";
import { exportSessionInRun } from "./export.ts";
import { getSessionExportDir } from "./export-folder.ts";
import type { ExportRunStretch } from "./export-progress.ts";
import { keepProjectExportOutcome, trackExportRun, type ExportRunReporter } from "./export-run.ts";
import { getChosenMontageMode, getExportSettings } from "./export-settings.ts";
import {
  estimateExportDurationMs,
  getExportWeightMs,
  getExportWorkload,
  type ExportWorkload,
} from "./export-workload.ts";
import { getExpectedOriginalStates } from "./originals.ts";
import {
  findForeignTopFile,
  getExportInFolder,
  hasProjectReadme,
  isTopOfOtherProject,
  removeProjectFolderTop,
  writeProjectFolderTop,
  type ProjectFolderTopOptions,
} from "./project-export-folder.ts";
import { findNothingToExportReason } from "./session-export-overview.ts";
import { defineErrors, type ErrorsOf, state, toFeldspurError, toWire, type WireError } from "@feldspur/core/errors";

const E = defineErrors("main/project-export", {
  /** A file the export would write at the top of the folder lies there already and is not Feldspur's own. */
  foreignReadme: state<{ dir: string; name: string }>(),
  /** The export of all sessions of another project lies in the folder; its LIESMICH would be replaced. */
  otherProjectInFolder: state<{ dir: string }>(),
  projectFileInFolder: state(),
  sessionChangedDuringExport: state(),
});
/** Errors from this module; their texts live in `apps/desktop/src/renderer/errors/texts/`. */
export type ProjectExportErrors = ErrorsOf<typeof E>;

/** What `runProjectExport` is given besides the folder: the settings, the software and the sessions. */
type ProjectExportOptions = ProjectFolderTopOptions & {
  sessionIds: readonly string[];
  /** Sessions for which findings about the originals are deliberately skipped (“Trotzdem ausgeben”, export anyway). */
  acceptOriginalsSessionIds?: readonly string[];
};

/** A chosen session with what its export has to do; null: nothing, it is current or has nothing to export. */
interface ChosenSession {
  session: FieldSession;
  exportWorkload: ExportWorkload | null;
}

/** The transcript of a session with the settings its export would use. */
const createExportTranscript = (store: ProjectStore, sessionId: string, settings: ExportSettings) =>
  createSessionTranscript(
    store,
    sessionId,
    getSessionTranscriptOptions(store, sessionId, getChosenMontageMode(settings)),
  );

/** What exporting this session into the folder has to do; null if it is current there or has nothing to export. */
function getWorkloadInFolder(
  store: ProjectStore,
  session: FieldSession,
  dir: string,
  options: ProjectExportOptions,
): ExportWorkload | null {
  const { methodsSummary, sessionInFolder } = getExportInFolder(store, session, dir, options.settings);
  if (sessionInFolder || methodsSummary.output.durationMs <= 0) return null;
  const settings = getExportSettings(store, session.id, options.settings);
  const sessionTranscript = createExportTranscript(store, session.id, settings);
  const plannedExportFiles = planExportFiles(store, session.id, {
    settings,
    lastExport: store.getExportRecord(session.id),
    sessionExportDir: getSessionExportDir(store, session.id, dir, getBaseName(store, sessionTranscript)),
    sessionTranscript,
    originalStates: getExpectedOriginalStates(sessionTranscript.input.sources),
  });
  return getExportWorkload(sessionTranscript, settings, plannedExportFiles);
}

/** Which stretch of the run each session is, by its expected duration among all chosen ones. */
function getRunStretch(chosenSessions: readonly ChosenSession[], sessionIndex: number): ExportRunStretch {
  const getWeightMs = ({ exportWorkload }: ChosenSession) => (exportWorkload ? getExportWeightMs(exportWorkload) : 0);
  const sumWeightsMs = (sessions: readonly ChosenSession[]) =>
    sessions.reduce((weightSumMs, chosenSession) => weightSumMs + getWeightMs(chosenSession), 0);
  const totalWeightMs = sumWeightsMs(chosenSessions);
  if (totalWeightMs === 0) return { startFraction: 0, lengthFraction: 0, remainingAfterwardsDurationMs: 0 };
  return {
    startFraction: sumWeightsMs(chosenSessions.slice(0, sessionIndex)) / totalWeightMs,
    lengthFraction: getWeightMs(chosenSessions[sessionIndex]!) / totalWeightMs,
    // Estimated anew for each session: the first montage video teaches how long the others take.
    remainingAfterwardsDurationMs: chosenSessions
      .slice(sessionIndex + 1)
      .reduce<number | null>((durationSumMs, { exportWorkload }) => {
        const durationMs = exportWorkload ? estimateExportDurationMs(exportWorkload) : 0;
        return durationSumMs === null || durationMs === null ? null : durationSumMs + durationMs;
      }, 0),
  };
}

/** How the export of a session ended, as the result of all sessions names it. */
function toProjectExportSessionOutcome(sessionExportOutcome: SessionExportOutcome): Partial<ProjectExportSession> {
  switch (sessionExportOutcome.kind) {
    case "written":
      return { outcome: "written", folder: basename(sessionExportOutcome.dir) };
    case "cancelled":
      return { outcome: "cancelled" };
    case "failed":
      return { outcome: "failed", error: sessionExportOutcome.error };
    case "held": {
      const { blocking, warnings } = sessionExportOutcome.originalsCheck;
      return {
        outcome: "held",
        blocking: blocking.length > 0,
        originalsCheckCounts: { blockingCount: blocking.length, warningCount: warnings.length },
      };
    }
  }
}

/** The run of an export of all sessions: what is exported into which folder, and what became of it so far. */
interface ProjectExportJob {
  store: ProjectStore;
  webContents: WebContents;
  dir: string;
  options: ProjectExportOptions;
  chosenSessions: readonly ChosenSession[];
}

/**
 * Exports one session into the folder, unless its export there is current already or it has nothing to export.
 *
 * @returns How that ended. A session that is gone meanwhile (undo) counts as failed and does not stop the others.
 */
async function exportSessionIntoFolder(
  exportRunReporter: ExportRunReporter,
  { store, webContents, dir, options, chosenSessions }: ProjectExportJob,
  sessionIndex: number,
): Promise<Partial<ProjectExportSession>> {
  const { session } = chosenSessions[sessionIndex]!;
  try {
    const { methodsSummary, sessionInFolder } = getExportInFolder(store, session, dir, options.settings);
    if (methodsSummary.output.durationMs <= 0) {
      const sessionTranscript = createExportTranscript(
        store,
        session.id,
        getExportSettings(store, session.id, options.settings),
      );
      const nothingToExportReason = findNothingToExportReason(store, session.id, sessionTranscript);
      return { outcome: "empty", nothingToExportReason: nothingToExportReason ?? undefined };
    }
    if (sessionInFolder) return { outcome: "unchanged", folder: sessionInFolder.folder };
    const sessionExportOutcome = await exportSessionInRun(
      exportRunReporter,
      {
        store,
        webContents,
        sessionId: session.id,
        targetExportDir: dir,
        options: {
          settings: options.settings,
          software: options.software,
          softwareRef: options.softwareRef,
          acceptOriginals: options.acceptOriginalsSessionIds?.includes(session.id),
          // With the originals, the project file goes once for all sessions into the top of the folder, not into every
          // session folder: it is the same for all and would otherwise be there ten times for ten sessions.
          projectFile: false,
        },
      },
      { runStretch: getRunStretch(chosenSessions, sessionIndex) },
    );
    return toProjectExportSessionOutcome(sessionExportOutcome);
  } catch (error) {
    return { outcome: "failed", error: toWire(toFeldspurError(error, "main/project-export")) };
  }
}

/**
 * Checks once more at the end which sessions lie in the folder exactly in their current state: whoever kept working
 * during the run may already have changed a session again. A session written or unchanged before that no longer
 * matches counts as failed.
 *
 * @returns The sessions for the LIESMICH (readme), how all of them ended, and how many chosen sessions are not (or no
 *   longer) in the folder.
 */
function checkSessionsInFolder(
  { store, dir, options }: ProjectExportJob,
  projectSessions: readonly ProjectExportSession[],
): {
  sessionsInFolder: ProjectFolder["sessions"];
  checkedSessions: ProjectExportSession[];
  unfinishedCount: number;
} {
  const sessionById = new Map(store.listSessions().map((session) => [session.id, session]));
  const sessionsInFolder: ProjectFolder["sessions"] = [];
  let unfinishedCount = 0;
  const checkedSessions = projectSessions.map((projectSession) => {
    if (projectSession.outcome === "empty") return projectSession;
    const session = sessionById.get(projectSession.sessionId);
    const sessionInFolder = session && getExportInFolder(store, session, dir, options.settings).sessionInFolder;
    if (sessionInFolder) {
      sessionsInFolder.push(sessionInFolder);
      return projectSession;
    }
    unfinishedCount++;
    const wasInFolder = projectSession.outcome === "written" || projectSession.outcome === "unchanged";
    return wasInFolder
      ? { ...projectSession, outcome: "failed" as const, error: toWire(E.sessionChangedDuringExport()) }
      : projectSession;
  });
  return { sessionsInFolder, checkedSessions, unfinishedCount };
}

/**
 * Makes the export folder ready: refuses one in which the export would have to replace files that are not its own, those
 * of another project, or the open project file with its copy, and takes away the top of an earlier export.
 */
function prepareProjectFolder(store: ProjectStore, dir: string, options: ProjectExportOptions): void {
  requireExportDir(dir);
  const { settings } = options;
  if (settings.originals && isSamePath(join(dir, getProjectFileName(store)), store.path)) throw E.projectFileInFolder();
  if (isTopOfOtherProject(store, dir)) throw E.otherProjectInFolder({ dir });
  const foreignFile = findForeignTopFile(store, dir, settings);
  if (foreignFile) throw E.foreignReadme({ dir, name: foreignFile });
  removeProjectFolderTop(store, dir);
}

/** Exports the sessions of a job one after the other and writes the top of the folder, if everything is there. */
async function exportSessionsIntoFolder(
  exportRunReporter: ExportRunReporter,
  projectExportJob: ProjectExportJob,
): Promise<ProjectExportOutcome> {
  const { store, dir, options, chosenSessions } = projectExportJob;
  const { signal, changeExportRun } = exportRunReporter;
  let projectSessions = getPendingSessions(chosenSessions);
  for (const [sessionIndex] of chosenSessions.entries()) {
    if (signal.aborted) break;
    const sessionOutcome = await exportSessionIntoFolder(exportRunReporter, projectExportJob, sessionIndex);
    projectSessions = projectSessions.map((projectSession, index) =>
      index === sessionIndex ? { ...projectSession, ...sessionOutcome } : projectSession,
    );
    changeExportRun({ sessionId: null, exportProgress: null, originalsCheckCounts: null, projectSessions });
  }
  const { sessionsInFolder, checkedSessions, unfinishedCount } = checkSessionsInFolder(
    projectExportJob,
    projectSessions,
  );
  const isComplete = sessionsInFolder.length > 0 && unfinishedCount === 0 && !signal.aborted;
  const projectExportOutcome = { dir, sessions: checkedSessions, cancelled: signal.aborted };
  if (!isComplete) return { ...projectExportOutcome, complete: false, files: [], exportDirError: null };
  try {
    const files = await writeProjectFolderTop(store, dir, sessionsInFolder, options);
    return { ...projectExportOutcome, complete: true, files, exportDirError: null };
  } catch (error) {
    // The sessions are exported all the same; only what stands on top of them is missing.
    return { ...projectExportOutcome, complete: false, files: [], exportDirError: toExportDirError(error) };
  }
}

/** An error about the export folder itself, as the outcome of an export of all sessions carries it. */
function toExportDirError(error: unknown): WireError {
  const exportDirError = toFeldspurError(error, "main/project-export");
  log("export", `project folder: ${exportDirError.code}`);
  return toWire(exportDirError);
}

/** The chosen sessions as they stand before the first one is exported. */
const getPendingSessions = (chosenSessions: readonly ChosenSession[]): ProjectExportSession[] =>
  chosenSessions.map(({ session }) => ({
    sessionId: session.id,
    title: session.title,
    plainDateString: session.date,
    outcome: "pending",
  }));

/** The whole export of all sessions within its run. A folder that cannot be used is an outcome, too. */
async function exportProjectInRun(
  exportRunReporter: ExportRunReporter,
  projectExportJob: ProjectExportJob,
): Promise<ProjectExportOutcome> {
  const { store, dir, options, chosenSessions } = projectExportJob;
  try {
    prepareProjectFolder(store, dir, options);
  } catch (error) {
    return {
      dir,
      sessions: getPendingSessions(chosenSessions),
      complete: false,
      files: [],
      cancelled: false,
      exportDirError: toExportDirError(error),
    };
  }
  log("export", `project folder ${dir}: ${chosenSessions.length} sessions`);
  return exportSessionsIntoFolder(exportRunReporter, projectExportJob);
}

/**
 * Exports the chosen sessions into the export folder `dir` as the running export and, if afterwards all of them lie
 * there in their current state, writes the shared LIESMICH.
 *
 * @returns What became of each session, or why the folder could not be used; also kept for a window that asks later
 *   (`getProjectExportOutcome`).
 * @throws `main/export-run.exportRunning` while another export runs.
 */
export async function runProjectExport(
  store: ProjectStore,
  webContents: WebContents,
  dir: string,
  options: ProjectExportOptions,
): Promise<ProjectExportOutcome> {
  const chosenSessions = store
    .listSessions()
    .filter((session) => options.sessionIds.includes(session.id))
    .sort((a, b) => a.date.localeCompare(b.date) || a.title.localeCompare(b.title))
    .map((session) => ({ session, exportWorkload: getWorkloadInFolder(store, session, dir, options) }));
  return trackExportRun(
    { kind: "project", sessionId: null, projectSessions: getPendingSessions(chosenSessions) },
    webContents,
    async (exportRunReporter) => {
      keepProjectExportOutcome(null);
      const projectExportJob = { store, webContents, dir, options, chosenSessions };
      const projectExportOutcome = await exportProjectInRun(exportRunReporter, projectExportJob);
      keepProjectExportOutcome(projectExportOutcome);
      return projectExportOutcome;
    },
  );
}

/** Path of the shared LIESMICH (readme) in an export folder, if it is there and Feldspur's own; otherwise null. */
export const findProjectReadmePath = (dir: string): string | null =>
  hasProjectReadme(dir) ? join(dir, README_NAME) : null;
