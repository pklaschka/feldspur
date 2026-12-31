/**
 * Exporting a session from the app: into its folder inside the export folder, as the running export
 * (`export-run.ts`), with every way it can end as an answer.
 *
 * `ipc/export.ts` receives the UI's calls and calls `runSessionExport`; an export of all sessions (`project-export.ts`)
 * calls `exportSessionInRun` once per session. This file connects the parts: the steps before writing
 * (`export-preparation.ts`), the session's folder (`export-folder.ts`), montage video, session transcript and companion
 * log from `packages/media` (`exportSession`), the progress (`export-progress.ts`), the record of the last export in
 * the project file (`export-record.ts`), the estimates that learn from it, and how much space a stopped export lacks
 * (`export-missing-space.ts`). Overlays and pictures from PDFs are drawn
 * by the UI (`export-renderer-bridge.ts`).
 */
import { randomUUID } from "node:crypto";
import { join } from "node:path";
import type { WebContents } from "electron";
import type { ExportSettings, ProjectStore } from "@feldspur/core";
import {
  getBaseName,
  createSessionTranscriptForExport,
  getMontageFormat,
  getMontageRenderWorkMs,
  getExportFileKind,
  getExportFingerprint,
  exportSession,
  log,
  requireExportFolder,
  type ExportFileProgress,
  type ExportResult,
  type SessionTranscript,
} from "@feldspur/media";
import { toFeldspurError, toWire } from "@feldspur/core/errors";
import type {
  ExportStartDefaults,
  SessionExportOutcomeWithoutStartDefaults,
  SessionExportOutcome,
  SessionExportOverrides,
} from "../../../shared/api/index.ts";
import { getExportContents } from "../export-contents.ts";
import { learnMontageRenderDuration } from "../export-duration.ts";
import { findFormerSessionExportFolder, getSessionExportFolder, getMontageCacheRoot } from "../export-folder.ts";
import { getMissingBytes } from "../export-missing-space.ts";
import { findPathToFix } from "../export-path-to-fix.ts";
import { allowShowingInFolder } from "../paths-to-show.ts";
import { countOriginalsCheck, prepareExport } from "../export-preparation.ts";
import {
  createExportProgress,
  WHOLE_EXPORT_RUN,
  type ExportProgressReporter,
  type ExportRunStretch,
} from "../export-progress.ts";
import { createExportRecordSaver } from "../export-record.ts";
import { askRendererForOverlays, askRendererForImageRefJPEGs } from "../export-renderer-bridge.ts";
import {
  forgetSessionExportOutcome,
  setProjectExportOutcome,
  setSessionExportOutcome,
  trackExportRun,
  type ExportRunReporter,
} from "../export-run.ts";
import { getProjectExportDefaults } from "./project-export-defaults.ts";
import { learnMontageSize } from "../montage-size.ts";
import { setAsideOneTimeExportFolders, useUpOneTimeExportFolder } from "../one-time-export-folder.ts";
import { createProjectFolderTopGuard } from "./project-export-folder.ts";
import { planSessionExport } from "./session-export-plan.ts";

/** One export of a session: the project, whose window page draws, which session, into which folder. */
export interface SessionExportJob {
  store: ProjectStore;
  /** The window page that draws overlays and pictures. */
  webContents: WebContents;
  sessionId: string;
  /** The export folder; the session gets a subfolder in it. */
  targetExportFolder: string;
  sessionExportOptions: SessionExportOptions;
}

/** What the export of a session is given besides the session and the folder. */
interface SessionExportOptions {
  /** The project's defaults, or them with a one-off deviation. */
  exportSettings: ExportSettings;
  /** Line about the software (version, DOI) for the LIESMICH (readme). */
  software?: string;
  /** Feldspur with version and address for the metadata (RO-Crate). */
  softwareRef?: { version: string; url: string };
  /**
   * The settings that differ from the project's defaults for this export only; the outcome carries them so that trying
   * again uses them.
   */
  overrides?: SessionExportOverrides;
  /** Deliberately skip findings of the check (missing required files still stop the export). */
  acceptOriginals?: boolean;
  /** Write every file, also those that could be kept in the folder. */
  rewriteAll?: boolean;
  /** Copy of the project file next to the originals (default yes); the project folder stores it once for all. */
  projectFile?: boolean;
}

/** What is known of an export while it runs, for the answer when it ends early. */
interface ExportTrace {
  /** For the files with their state, and to stop it; null until there is one. */
  exportProgress: ExportProgressReporter | null;
  /** The session's folder; null before the check of the originals is over. */
  sessionExportFolder: string | null;
}

/** What an export of a session does beyond its own folder, and which part of the run it is. */
interface SessionExportSurroundings {
  runStretch?: ExportRunStretch;
  /** The session's folder, right before the first file is written. */
  onWriting?: (sessionExportFolder: string) => void;
}

/**
 * Exports one session as the running export. If the export folder holds the shared LIESMICH (readme) of an earlier
 * export of all sessions, that is taken away before the first file changes, and written anew if afterwards every
 * session in the folder is current again.
 *
 * @returns How it ended, also when it failed.
 * @throws `main/export-run.exportRunning` while another export runs.
 */
export async function runSessionExport(sessionExportJob: SessionExportJob): Promise<SessionExportOutcome> {
  const { store, webContents, sessionId, targetExportFolder, sessionExportOptions } = sessionExportJob;
  return trackExportRun(
    { exportRunKind: "session", sessionId, projectSessions: null },
    webContents,
    async (exportRunReporter) => {
      // What the last export of all sessions said about each session no longer holds once one of them is exported.
      setProjectExportOutcome(null);
      const projectFolderTopGuard = createProjectFolderTopGuard(store, targetExportFolder, sessionExportOptions);
      const takeUpOneTimeExportFolders = setAsideOneTimeExportFolders([sessionId], targetExportFolder);
      const sessionExportOutcome = await exportSessionInRun(exportRunReporter, sessionExportJob, {
        onWriting: (sessionExportFolder) => projectFolderTopGuard.removeOutdatedTop(sessionExportFolder),
      });
      takeUpOneTimeExportFolders();
      if (sessionExportOutcome.outcomeKind === "written") {
        useUpOneTimeExportFolder(sessionId, targetExportFolder);
        await projectFolderTopGuard.restoreTop();
      }
      return sessionExportOutcome;
    },
  );
}

/**
 * Exports one session within a run, from the check of the originals to the record in the project file. Never throws:
 * however it ends is the answer, and it is kept for a window that asks later (`getSessionExportOutcome`).
 *
 * @param surroundings Which part of the run it is, and what else is due before the first file is written.
 */
export async function exportSessionInRun(
  exportRunReporter: ExportRunReporter,
  sessionExportJob: SessionExportJob,
  surroundings: SessionExportSurroundings = {},
): Promise<SessionExportOutcome> {
  const {
    sessionId,
    targetExportFolder,
    sessionExportOptions: { overrides },
  } = sessionExportJob;
  const { abortSignal, changeExportRun } = exportRunReporter;
  const exportTrace: ExportTrace = { exportProgress: null, sessionExportFolder: null };
  const getExportFiles = (): ExportFileProgress[] => exportTrace.exportProgress?.getExportFiles() ?? [];
  forgetSessionExportOutcome(sessionId);
  changeExportRun({ sessionId, exportProgress: null, originalsCheckCounts: null });
  const { exportFolder, videoHeight } = getProjectExportDefaults(sessionExportJob.store);
  const startDefaults: ExportStartDefaults = { exportFolder, videoHeight };
  const outcomeWithoutStartDefaults = await writeSessionExport(
    exportRunReporter,
    sessionExportJob,
    surroundings,
    exportTrace,
  )
    .finally(() => exportTrace.exportProgress?.stop())
    .catch(async (failure: unknown): Promise<SessionExportOutcomeWithoutStartDefaults> => {
      if (abortSignal.aborted) {
        return { outcomeKind: "cancelled", exportFiles: getExportFiles(), targetExportFolder, overrides };
      }
      const error = toFeldspurError(failure, "main/export");
      log("export", `failed: ${error.code}`);
      const exportFiles = getExportFiles();
      const { store, sessionExportOptions } = sessionExportJob;
      const stoppedExport = {
        store,
        sessionId,
        targetExportFolder,
        chosenSettings: sessionExportOptions.exportSettings,
      };
      const missingBytes = await getMissingBytes(error, stoppedExport, exportFiles);
      const pathToFix = findPathToFix(error, {
        targetExportFolder,
        sessionExportFolder: exportTrace.sessionExportFolder,
      });
      return {
        outcomeKind: "failed",
        error: toWire(error),
        exportFiles,
        targetExportFolder,
        overrides,
        missingBytes,
        pathToFix,
      };
    });
  const sessionExportOutcome: SessionExportOutcome = {
    ...outcomeWithoutStartDefaults,
    outcomeId: randomUUID(),
    startDefaults,
  };
  setSessionExportOutcome(sessionId, sessionExportOutcome);
  return sessionExportOutcome;
}

/**
 * The export itself, as far as it goes well: check originals, measure missing volume levels, record the state, have
 * the files written, record the export. Cancel and errors are thrown.
 *
 * @param exportTrace Filled in on the way.
 */
async function writeSessionExport(
  exportRunReporter: ExportRunReporter,
  { store, webContents, sessionId, targetExportFolder, sessionExportOptions }: SessionExportJob,
  { runStretch = WHOLE_EXPORT_RUN, onWriting }: SessionExportSurroundings,
  exportTrace: ExportTrace,
): Promise<SessionExportOutcomeWithoutStartDefaults> {
  const { abortSignal, changeExportRun } = exportRunReporter;
  const startedEpochMs = Date.now();
  requireExportFolder(targetExportFolder);
  const { exportSettings, exportWorkload } = planSessionExport(store, sessionId, {
    chosenSettings: sessionExportOptions.exportSettings,
    targetExportFolder,
    rewriteAll: sessionExportOptions.rewriteAll,
  });
  const progress = createExportProgress(exportRunReporter, exportWorkload, runStretch);
  exportTrace.exportProgress = progress;
  const { originalsCheck, isHeld } = await prepareExport(
    store,
    sessionId,
    { video: exportSettings.video, acceptOriginals: sessionExportOptions.acceptOriginals === true, abortSignal },
    progress,
  );
  const originalsCheckCounts = countOriginalsCheck(originalsCheck);
  if (isHeld)
    return { outcomeKind: "held", originalsCheck, targetExportFolder, overrides: sessionExportOptions.overrides };
  changeExportRun({ originalsCheckCounts });
  // State at the start: whatever changes during the export goes into the next one (and makes this one stale).
  const sessionTranscript = createSessionTranscriptForExport(store, sessionId, exportSettings);
  const folder = getSessionExportFolder(store, sessionId, targetExportFolder, getBaseName(store, sessionTranscript));
  exportTrace.sessionExportFolder = folder;
  const formerSessionExportFolder = findFormerSessionExportFolder(store, sessionId, folder);
  // The card of the finished export offers to show it (“Früheren Ordner zeigen”).
  if (formerSessionExportFolder !== null) allowShowingInFolder(formerSessionExportFolder);
  const exportRecordSaver = createExportRecordSaver(store, {
    sessionId,
    folder,
    exportSettings,
    fingerprint: getExportFingerprint(store, sessionId, exportSettings, sessionTranscript),
    montageId: sessionTranscript.header.montageId,
    montageDurationMs: sessionTranscript.plan.durationMs,
    newestExportedStepNumber: store.history.getNewestLoggedStepNumber(),
  });
  const exportResult = await exportSession(store, sessionId, folder, {
    ...getExportContents(store, sessionId, exportSettings),
    sessionTranscript,
    originalStates: new Map(originalsCheck.checks.map((fileCheck) => [fileCheck.sourceId, fileCheck.state])),
    abortSignal,
    overlay: askRendererForOverlays(webContents, abortSignal),
    renderImage: askRendererForImageRefJPEGs(webContents, abortSignal),
    software: sessionExportOptions.software,
    softwareRef: sessionExportOptions.softwareRef,
    projectFile: sessionExportOptions.projectFile,
    cacheFolder: join(getMontageCacheRoot(), sessionId),
    onProgress: progress.reportStep,
    onFiles: progress.reportFiles,
    onMontagePosition: progress.noteMontagePosition,
    previousExport: exportRecordSaver.previousExport ?? undefined,
    rewriteAll: sessionExportOptions.rewriteAll,
    onWriting: () => {
      exportRecordSaver.noteWriting();
      onWriting?.(folder);
    },
    onFolderStateChange: exportRecordSaver.noteFolderState,
  });
  const tookDurationMs = Date.now() - startedEpochMs;
  exportRecordSaver.saveFinished(exportResult, tookDurationMs);
  learnFromMontageVideo(sessionTranscript, exportSettings, exportResult, progress.getExportFiles());
  return {
    outcomeKind: "written",
    folder: exportResult.folder,
    tookDurationMs,
    originalsCheckCounts,
    formerSessionExportFolder,
  };
}

/** Lets the estimates of size and duration learn from the montage video, if this export wrote one. */
function learnFromMontageVideo(
  sessionTranscript: SessionTranscript,
  settings: ExportSettings,
  exportResult: ExportResult,
  exportFiles: readonly ExportFileProgress[],
): void {
  if (!exportFiles.some(({ exportFileKind, state }) => exportFileKind === "montageVideo" && state === "done")) return;
  const montageFormat = getMontageFormat(settings);
  const montageFileName = exportResult.files.find((fileName) => getExportFileKind(fileName) === "montageVideo");
  if (montageFileName)
    learnMontageSize(
      sessionTranscript,
      join(exportResult.folder, montageFileName),
      settings.deviceTracks,
      montageFormat,
    );
  if (exportResult.montageRenderDurationMs !== null)
    learnMontageRenderDuration(
      getMontageRenderWorkMs(sessionTranscript, montageFormat),
      montageFormat,
      exportResult.montageRenderDurationMs,
    );
}
