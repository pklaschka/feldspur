/**
 * “Alle Einsätze ausgeben” (export all sessions) in the overview (issue #209): export the chosen sessions one after
 * another into the export folder, one subfolder per session, exactly as the export of a single session does
 * (`exportSessionInRun` in `session-export.ts`), all of it as one running export (`export-run.ts`). On top, a LIESMICH
 * (readme) is written with the tables across all sessions, the field calendar and the list of folders, and on request
 * also the metadata (RO-Crate) for the whole project (`project-export-folder.ts`).
 *
 * Two rules keep the folder honest:
 * - A session whose export in the folder already matches the current state and settings is not exported again.
 * - The shared LIESMICH exists only if every chosen session lies in the folder in its current state. An older one
 *   disappears at the start; if a session remains open (originals check, error, cancel), it is missing until a further
 *   run has exported everything. So it never describes a state that is not in the folder.
 */
import { join } from "node:path";
import type { WebContents } from "electron";
import type { FieldSession, ProjectStore } from "@feldspur/core";
import {
  createSessionTranscriptForExport,
  getProjectFileName,
  isSameFile,
  log,
  README_NAME,
  requireExportFolder,
  type ProjectFolder,
} from "@feldspur/media";
import type {
  ProjectExportOutcome,
  SessionInProjectExportOutcome,
  ProjectExportSessionOutcome,
  SessionExportOutcome,
} from "../shared/api.ts";
import { exportSessionInRun } from "./session-export.ts";
import { findPathToFix } from "./export-path-to-fix.ts";
import { setAsideOneTimeExportFolders } from "./one-time-export-folder.ts";
import type { ExportRunStretch } from "./export-progress.ts";
import { setProjectExportOutcome, trackExportRun, type ExportRunReporter } from "./export-run.ts";
import { getExportSettings } from "./export-settings.ts";
import { estimateExportDurationMs, getExportWeightMs, type ExportWorkload } from "./export-workload.ts";
import { planSessionExport } from "./session-export-plan.ts";
import { toProjectSession } from "./material-date.ts";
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
import {
  defineErrors,
  type ErrorsOf,
  defineStateError,
  toFeldspurError,
  toWire,
  type WireError,
} from "@feldspur/core/errors";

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

/** The run of an export of all sessions: what is exported into which folder, and what became of it so far. */
interface ProjectExportJob {
  store: ProjectStore;
  webContents: WebContents;
  folder: string;
  projectExportOptions: ProjectExportOptions;
  chosenSessions: readonly ChosenSession[];
}

const E = defineErrors("main/project-export", {
  /** A file the export would write at the top of the folder lies there already and is not Feldspur's own. */
  foreignReadme: defineStateError<{ folder: string; name: string }>(),
  /** The export of all sessions of another project lies in the folder; its LIESMICH would be replaced. */
  otherProjectInFolder: defineStateError<{ folder: string }>(),
  projectFileInFolder: defineStateError(),
  sessionChangedDuringExport: defineStateError(),
});
/** Errors from this module; their texts live in `apps/desktop/src/renderer/errors/texts/`. */
export type ProjectExportErrors = ErrorsOf<typeof E>;

/**
 * Exports the chosen sessions into the export folder as the running export and, if afterwards all of them lie
 * there in their current state, writes the shared LIESMICH.
 *
 * @returns What became of each session, or why the folder could not be used; also kept for a window that asks later
 *   (`getProjectExportOutcome`).
 * @throws `main/export-run.exportRunning` while another export runs.
 */
export async function runProjectExport(
  store: ProjectStore,
  webContents: WebContents,
  folder: string,
  projectExportOptions: ProjectExportOptions,
): Promise<ProjectExportOutcome> {
  const chosenSessions = store
    .listSessions()
    .filter((session) => projectExportOptions.sessionIds.includes(session.id))
    .sort((a, b) => a.date.localeCompare(b.date) || a.title.localeCompare(b.title))
    .map((session) => ({ session, exportWorkload: getWorkloadInFolder(store, session, folder, projectExportOptions) }));
  return trackExportRun(
    { exportRunKind: "project", sessionId: null, projectSessions: getPendingSessions(store, chosenSessions) },
    webContents,
    async (exportRunReporter) => {
      setProjectExportOutcome(null);
      const takeUpOneTimeExportFolders = setAsideOneTimeExportFolders(projectExportOptions.sessionIds, folder);
      const projectExportJob = { store, webContents, folder, projectExportOptions, chosenSessions };
      const projectExportOutcome = await exportProjectInRun(exportRunReporter, projectExportJob).finally(
        takeUpOneTimeExportFolders,
      );
      setProjectExportOutcome(projectExportOutcome);
      return projectExportOutcome;
    },
  );
}

/** Path of the shared LIESMICH (readme) in an export folder, if it is there and Feldspur's own; otherwise null. */
export function findProjectReadmePath(folder: string): string | null {
  return hasProjectReadme(folder) ? join(folder, README_NAME) : null;
}

/** What exporting this session into the folder has to do; null if it is current there or has nothing to export. */
function getWorkloadInFolder(
  store: ProjectStore,
  session: FieldSession,
  targetExportFolder: string,
  options: ProjectExportOptions,
): ExportWorkload | null {
  const { methodsSummary, sessionInFolder } = getExportInFolder(
    store,
    session,
    targetExportFolder,
    options.exportSettings,
  );
  if (sessionInFolder || methodsSummary.expectedExportOutput.durationMs <= 0) return null;
  return planSessionExport(store, session.id, { chosenSettings: options.exportSettings, targetExportFolder })
    .exportWorkload;
}

/** The whole export of all sessions within its run. A folder that cannot be used is an outcome, too. */
async function exportProjectInRun(
  exportRunReporter: ExportRunReporter,
  projectExportJob: ProjectExportJob,
): Promise<ProjectExportOutcome> {
  const { store, folder, projectExportOptions, chosenSessions } = projectExportJob;
  try {
    prepareProjectFolder(store, folder, projectExportOptions);
  } catch (error) {
    return {
      folder,
      sessions: getPendingSessions(store, chosenSessions),
      isComplete: false,
      files: [],
      ...toExportFolderFailure(error, folder),
    };
  }
  log("export", `project folder ${folder}: ${chosenSessions.length} sessions`);
  return exportSessionsIntoFolder(exportRunReporter, projectExportJob);
}

/**
 * Makes the export folder ready: refuses one in which the export would have to replace files that are not its own, those
 * of another project, or the open project file with its copy, and takes away the top of an earlier export.
 */
function prepareProjectFolder(store: ProjectStore, folder: string, options: ProjectExportOptions): void {
  requireExportFolder(folder);
  const { exportSettings } = options;
  if (exportSettings.originals && isSameFile(join(folder, getProjectFileName(store)), store.path))
    throw E.projectFileInFolder();
  if (isTopOfOtherProject(store, folder)) throw E.otherProjectInFolder({ folder });
  const foreignFile = findForeignTopFile(store, folder, exportSettings);
  if (foreignFile) throw E.foreignReadme({ folder, name: foreignFile });
  removeProjectFolderTop(store, folder);
}

/** Exports the sessions of a job one after the other and writes the top of the folder, if everything is there. */
async function exportSessionsIntoFolder(
  exportRunReporter: ExportRunReporter,
  projectExportJob: ProjectExportJob,
): Promise<ProjectExportOutcome> {
  const { store, folder, projectExportOptions, chosenSessions } = projectExportJob;
  const { abortSignal, changeExportRun } = exportRunReporter;
  let projectSessions = getPendingSessions(store, chosenSessions);
  for (const [sessionIndex] of chosenSessions.entries()) {
    if (abortSignal.aborted) break;
    const outcome = await exportSessionIntoFolder(exportRunReporter, projectExportJob, sessionIndex);
    projectSessions = projectSessions.map((projectSession, index) =>
      index === sessionIndex ? { ...projectSession, outcome } : projectSession,
    );
    changeExportRun({ sessionId: null, exportProgress: null, originalsCheckCounts: null, projectSessions });
  }
  const { sessionsInFolder, checkedSessions, unfinishedCount } = checkSessionsInFolder(
    projectExportJob,
    projectSessions,
  );
  const isComplete = sessionsInFolder.length > 0 && unfinishedCount === 0 && !abortSignal.aborted;
  const projectExportOutcome = { folder, sessions: checkedSessions };
  if (!isComplete)
    return { ...projectExportOutcome, isComplete: false, files: [], exportFolderError: null, pathToFix: null };
  try {
    const files = await writeProjectFolderTop(store, folder, sessionsInFolder, projectExportOptions);
    return { ...projectExportOutcome, isComplete: true, files, exportFolderError: null, pathToFix: null };
  } catch (error) {
    // The sessions are exported all the same; only what stands on top of them is missing.
    return { ...projectExportOutcome, isComplete: false, files: [], ...toExportFolderFailure(error, folder) };
  }
}

/**
 * Exports one session into the folder, unless its export there is current already or it has nothing to export.
 *
 * @returns How that ended. A session that is gone meanwhile (undo) counts as failed and does not stop the others.
 */
async function exportSessionIntoFolder(
  exportRunReporter: ExportRunReporter,
  { store, webContents, folder, projectExportOptions, chosenSessions }: ProjectExportJob,
  sessionIndex: number,
): Promise<ProjectExportSessionOutcome> {
  const { session } = chosenSessions[sessionIndex]!;
  try {
    const { methodsSummary, sessionInFolder } = getExportInFolder(
      store,
      session,
      folder,
      projectExportOptions.exportSettings,
    );
    if (methodsSummary.expectedExportOutput.durationMs <= 0) {
      const sessionTranscript = createSessionTranscriptForExport(
        store,
        session.id,
        getExportSettings(store, session.id, projectExportOptions.exportSettings),
      );
      const nothingToExportReason = findNothingToExportReason(store, session.id, sessionTranscript);
      return { outcomeKind: "empty", nothingToExportReason: nothingToExportReason ?? "noMaterial" };
    }
    if (sessionInFolder) return { outcomeKind: "unchanged" };
    const sessionExportOutcome = await exportSessionInRun(
      exportRunReporter,
      {
        store,
        webContents,
        sessionId: session.id,
        targetExportFolder: folder,
        sessionExportOptions: {
          exportSettings: projectExportOptions.exportSettings,
          software: projectExportOptions.software,
          softwareRef: projectExportOptions.softwareRef,
          acceptOriginals: projectExportOptions.acceptOriginalsSessionIds?.includes(session.id),
          // With the originals, the project file goes once for all sessions into the top of the folder, not into every
          // session folder: it is the same for all and would otherwise be there ten times for ten sessions.
          projectFile: false,
        },
      },
      { runStretch: getRunStretch(chosenSessions, sessionIndex) },
    );
    return toProjectExportSessionOutcome(sessionExportOutcome);
  } catch (error) {
    return { outcomeKind: "failed", error: toWire(toFeldspurError(error, "main/project-export")) };
  }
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
function toProjectExportSessionOutcome(sessionExportOutcome: SessionExportOutcome): ProjectExportSessionOutcome {
  switch (sessionExportOutcome.outcomeKind) {
    case "written":
    case "cancelled":
      return { outcomeKind: sessionExportOutcome.outcomeKind };
    case "failed":
      return { outcomeKind: "failed", error: sessionExportOutcome.error };
    case "held": {
      const { blocking, warnings } = sessionExportOutcome.originalsCheck;
      return { outcomeKind: "held", blockingOriginalCount: blocking.length, warningOriginalCount: warnings.length };
    }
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
  { store, folder, projectExportOptions }: ProjectExportJob,
  projectSessions: readonly SessionInProjectExportOutcome[],
): {
  sessionsInFolder: ProjectFolder["sessions"];
  checkedSessions: SessionInProjectExportOutcome[];
  unfinishedCount: number;
} {
  const sessionById = new Map(store.listSessions().map((session) => [session.id, session]));
  const sessionsInFolder: ProjectFolder["sessions"] = [];
  let unfinishedCount = 0;
  const checkedSessions = projectSessions.map((projectSession) => {
    if (projectSession.outcome.outcomeKind === "empty") return projectSession;
    const session = sessionById.get(projectSession.sessionId);
    const sessionInFolder =
      session && getExportInFolder(store, session, folder, projectExportOptions.exportSettings).sessionInFolder;
    if (sessionInFolder) {
      sessionsInFolder.push(sessionInFolder);
      return projectSession;
    }
    unfinishedCount++;
    const wasInFolder =
      projectSession.outcome.outcomeKind === "written" || projectSession.outcome.outcomeKind === "unchanged";
    return wasInFolder
      ? {
          ...projectSession,
          outcome: { outcomeKind: "failed" as const, error: toWire(E.sessionChangedDuringExport()) },
        }
      : projectSession;
  });
  return { sessionsInFolder, checkedSessions, unfinishedCount };
}

/** An error about the export folder itself, as the outcome of an export of all sessions carries it. */
function toExportFolderFailure(
  error: unknown,
  folder: string,
): Pick<ProjectExportOutcome, "pathToFix"> & { exportFolderError: WireError } {
  const exportFolderError = toFeldspurError(error, "main/project-export");
  log("export", `project folder: ${exportFolderError.code}`);
  return {
    exportFolderError: toWire(exportFolderError),
    pathToFix: findPathToFix(exportFolderError, { targetExportFolder: folder, sessionExportFolder: null }),
  };
}

/** The chosen sessions as they stand before the first one is exported. */
function getPendingSessions(
  store: ProjectStore,
  chosenSessions: readonly ChosenSession[],
): SessionInProjectExportOutcome[] {
  return chosenSessions.map(({ session }) => ({
    sessionId: session.id,
    title: session.title,
    plainDateString: toProjectSession(store, session).isDateAwaitingMaterial ? null : session.date,
    outcome: { outcomeKind: "pending" },
  }));
}
