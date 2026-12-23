/**
 * Exporting a session from the app: into its folder inside the export folder, as the running export
 * (`export-run.ts`), with every way it can end as an answer.
 *
 * `ipc/export.ts` receives the UI's calls and calls `runSessionExport`; an export of all sessions (`project-export.ts`)
 * calls `exportSessionInRun` once per session. This file connects the parts: the steps before writing
 * (`export-preparation.ts`), the session's folder (`export-folder.ts`), montage video, session transcript and companion
 * log from `packages/media` (`exportSession`), the progress (`export-progress.ts`), the record of the last export in
 * the project file (`export-record.ts`) and the estimates that learn from it. Overlays and stills from PDFs are drawn
 * by the UI (`export-renderer-bridge.ts`).
 */
import { join } from "node:path";
import type { WebContents } from "electron";
import type { ExportSettings, ProjectStore } from "@feldspur/core";
import {
  getBaseName,
  createSessionTranscript,
  getSessionTranscriptOptions,
  exportFingerprint,
  ensureSpace,
  exportSession,
  getMontageVideoSpaceNeeds,
  log,
  planExportFiles,
  requireExportDir,
  type ExportFileProgress,
  type ExportResult,
  type SessionTranscript,
} from "@feldspur/media";
import { toFeldspurError, toWire, type FeldspurError } from "@feldspur/core/errors";
import type { SessionExportOutcome, SessionExportOverrides } from "../shared/api.ts";
import { getExportContents } from "./export-contents.ts";
import { learnMontageRenderDuration } from "./export-duration.ts";
import { findFormerSessionExportDir, getSessionExportDir, getMontageCacheRoot } from "./export-folder.ts";
import { countOriginalsCheck, prepareExport } from "./export-preparation.ts";
import { createExportProgress, WHOLE_EXPORT_RUN, type ExportRunStretch } from "./export-progress.ts";
import { createExportRecordSaver } from "./export-record.ts";
import { askRendererForOverlays, askRendererForStills } from "./export-renderer-bridge.ts";
import {
  forgetSessionExportOutcome,
  keepSessionExportOutcome,
  trackExportRun,
  type ExportRunReporter,
} from "./export-run.ts";
import { getChosenMontageMode, getExportSettings, getMontageFormat } from "./export-settings.ts";
import { getExportWorkload } from "./export-workload.ts";
import { getSizeFactor, learnMontageSize } from "./montage-size.ts";
import { getExpectedOriginalStates } from "./originals.ts";
import { createProjectFolderTopGuard } from "./project-export-folder.ts";

/** What the export of a session is given besides the session and the folder. */
interface SessionExportOptions {
  /** The project's defaults, or them with a one-off deviation. */
  settings: ExportSettings;
  /** Line about the software (version, DOI) for the LIESMICH (readme). */
  software?: string;
  /** Feldspur with version and address for the metadata (RO-Crate). */
  softwareRef?: { version: string; url: string };
  /** What `settings` holds only for this export, for an outcome that offers to try again. */
  overrides?: SessionExportOverrides;
  /** Deliberately skip findings of the check (missing required files still stop the export). */
  acceptOriginals?: boolean;
  /** Write every file, also those that could stay in the folder. */
  rewriteAll?: boolean;
  /** Copy of the project file next to the originals (default yes); the project folder stores it once for all. */
  projectFile?: boolean;
}

/** One export of a session: the project, whose window page draws, which session, into which folder. */
export interface SessionExportJob {
  store: ProjectStore;
  /** The window page that draws overlays and stills. */
  webContents: WebContents;
  sessionId: string;
  /** The export folder; the session gets a subfolder in it. */
  targetExportDir: string;
  options: SessionExportOptions;
}

/** What an export of a session does beyond its own folder, and which part of the run it is. */
interface SessionExportSurroundings {
  runStretch?: ExportRunStretch;
  /** The session's folder, right before the first file is written. */
  onWriting?: (sessionExportDir: string) => void;
}

/** Lets the estimates of size and duration learn from a montage video that was just rendered. */
function learnFromMontageVideo(
  sessionTranscript: SessionTranscript,
  settings: ExportSettings,
  exportResult: ExportResult,
): void {
  const montageFormat = getMontageFormat(settings);
  const montageFileName = exportResult.files.find((fileName) => fileName.endsWith(".mp4"));
  if (montageFileName)
    learnMontageSize(sessionTranscript, join(exportResult.dir, montageFileName), settings.deviceTracks, montageFormat);
  if (exportResult.montageRenderDurationMs !== null)
    learnMontageRenderDuration(exportResult.durationMs, montageFormat, exportResult.montageRenderDurationMs);
}

/**
 * The export itself, as far as it goes well: check originals, measure missing volume levels, record the state, have
 * the files written, record the export. Cancel and errors are thrown.
 *
 * @param noteExportFiles Told how to get the files with their state, for the answer when the export ends early.
 */
async function writeSessionExport(
  exportRunReporter: ExportRunReporter,
  { store, webContents, sessionId, targetExportDir, options }: SessionExportJob,
  { runStretch = WHOLE_EXPORT_RUN, onWriting }: SessionExportSurroundings,
  noteExportFiles: (getExportFiles: () => ExportFileProgress[]) => void,
): Promise<SessionExportOutcome> {
  const { signal, changeExportRun } = exportRunReporter;
  const startedEpochMs = Date.now();
  requireExportDir(targetExportDir);
  const settings = getExportSettings(store, sessionId, options.settings);
  const montageOptions = getSessionTranscriptOptions(store, sessionId, getChosenMontageMode(settings));
  const plannedTranscript = createSessionTranscript(store, sessionId, montageOptions);
  const plannedExportFiles = planExportFiles(store, sessionId, {
    settings,
    lastExport: store.getExportRecord(sessionId),
    sessionExportDir: getSessionExportDir(store, sessionId, targetExportDir, getBaseName(store, plannedTranscript)),
    sessionTranscript: plannedTranscript,
    originalStates: getExpectedOriginalStates(plannedTranscript.input.sources),
  });
  const exportWorkload = getExportWorkload(plannedTranscript, settings, plannedExportFiles, options.rewriteAll);
  const progress = createExportProgress(exportRunReporter, exportWorkload, runStretch);
  noteExportFiles(progress.getExportFiles);
  const { originalsCheck, isHeld } = await prepareExport(
    store,
    sessionId,
    { video: settings.video, acceptOriginals: options.acceptOriginals === true, signal },
    progress,
  );
  const originalsCheckCounts = countOriginalsCheck(originalsCheck);
  if (isHeld) return { kind: "held", originalsCheck, targetExportDir, overrides: options.overrides };
  changeExportRun({ originalsCheckCounts });
  // State at the start: whatever changes during the export goes into the next one (and makes this one stale).
  const sessionTranscript = createSessionTranscript(store, sessionId, montageOptions);
  const dir = getSessionExportDir(store, sessionId, targetExportDir, getBaseName(store, sessionTranscript));
  const exportRecordSaver = createExportRecordSaver(store, {
    sessionId,
    dir,
    settings,
    fingerprint: exportFingerprint(store, sessionId, settings, sessionTranscript),
    montageId: sessionTranscript.header.montageId,
    montageDurationMs: sessionTranscript.plan.durationMs,
  });
  const exportResult = await exportSession(store, sessionId, dir, {
    ...getExportContents(store, sessionId, settings),
    sessionTranscript,
    originalStates: new Map(originalsCheck.checks.map((fileCheck) => [fileCheck.sourceId, fileCheck.state])),
    signal,
    overlay: askRendererForOverlays(webContents, signal),
    renderImage: askRendererForStills(webContents, signal),
    software: options.software,
    softwareRef: options.softwareRef,
    projectFile: options.projectFile,
    cacheDir: join(getMontageCacheRoot(), sessionId),
    onProgress: progress.reportStep,
    onFiles: progress.reportFiles,
    onMontagePosition: progress.noteMontagePosition,
    previousExport: exportRecordSaver.previousExport ?? undefined,
    rewriteAll: options.rewriteAll,
    onWriting: () => {
      exportRecordSaver.noteWriting();
      onWriting?.(dir);
    },
    onFolderStateChange: exportRecordSaver.noteFolderState,
  });
  const formerSessionExportDir = findFormerSessionExportDir(store, sessionId, dir);
  const tookDurationMs = Date.now() - startedEpochMs;
  exportRecordSaver.saveFinished(exportResult, tookDurationMs);
  const isMontageVideoKept = progress
    .getExportFiles()
    .some((exportFile) => exportFile.kind === "montageVideo" && exportFile.state === "kept");
  if (settings.video && !isMontageVideoKept) learnFromMontageVideo(sessionTranscript, settings, exportResult);
  return { kind: "written", dir: exportResult.dir, tookDurationMs, originalsCheckCounts, formerSessionExportDir };
}

/** How much space `media/export.notEnoughSpace` says is missing, in bytes; null for any other error. */
function getStatedMissingBytes(error: FeldspurError): number | null {
  if (error.code !== "media/export.notEnoughSpace") return null;
  const { missingBytes } = error.params as { missingBytes?: unknown };
  return typeof missingBytes === "number" ? missingBytes : null;
}

/**
 * How much space is missing for an export that stopped for lack of it, in bytes.
 *
 * @param exportFiles The files of the export with their state when it stopped.
 * @returns null if the error is about something else, or if nothing useful can be said.
 */
async function getMissingBytes(
  error: FeldspurError,
  { store, sessionId, targetExportDir, options }: SessionExportJob,
  exportFiles: readonly ExportFileProgress[],
): Promise<number | null> {
  if (error.code !== "media/write-check.diskFull") return getStatedMissingBytes(error);
  // The disk filled up although the check before had found enough. Now that the unfinished montage video is gone, the
  // same check says what it would still need.
  const isMontageVideoOpen = exportFiles.some(
    ({ kind, state }) => kind === "montageVideo" && state !== "done" && state !== "kept",
  );
  if (!isMontageVideoOpen) return null;
  try {
    const settings = getExportSettings(store, sessionId, options.settings);
    const montageOptions = getSessionTranscriptOptions(store, sessionId, getChosenMontageMode(settings));
    const spaceNeeds = await getMontageVideoSpaceNeeds(
      createSessionTranscript(store, sessionId, montageOptions),
      targetExportDir,
      {
        format: getMontageFormat(settings),
        deviceTracks: settings.deviceTracks,
        cacheDir: join(getMontageCacheRoot(), sessionId),
        sizeFactor: getSizeFactor(),
      },
    );
    await ensureSpace(spaceNeeds);
    return null;
  } catch (spaceError) {
    return getStatedMissingBytes(toFeldspurError(spaceError, "main/export"));
  }
}

/** The files of an export that ended early: the one being written then is not in the folder. */
const getExportFilesAtEnd = (
  exportFiles: readonly ExportFileProgress[],
  stateOfUnfinishedFile: "pending" | "failed",
): ExportFileProgress[] =>
  exportFiles.map((exportFile) =>
    exportFile.state === "active" ? { ...exportFile, state: stateOfUnfinishedFile } : exportFile,
  );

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
    targetExportDir,
    options: { overrides },
  } = sessionExportJob;
  const { signal, changeExportRun } = exportRunReporter;
  let getExportFiles = (): ExportFileProgress[] => [];
  forgetSessionExportOutcome(sessionId);
  changeExportRun({ sessionId, exportProgress: null, originalsCheckCounts: null });
  const sessionExportOutcome = await writeSessionExport(
    exportRunReporter,
    sessionExportJob,
    surroundings,
    (getFiles) => (getExportFiles = getFiles),
  ).catch(async (failure: unknown): Promise<SessionExportOutcome> => {
    if (signal.aborted) {
      const exportFiles = getExportFilesAtEnd(getExportFiles(), "pending");
      return { kind: "cancelled", exportFiles, targetExportDir, overrides };
    }
    const error = toFeldspurError(failure, "main/export");
    log("export", `failed: ${error.code}`);
    const exportFiles = getExportFilesAtEnd(getExportFiles(), "failed");
    const missingBytes = await getMissingBytes(error, sessionExportJob, exportFiles);
    return { kind: "failed", error: toWire(error), exportFiles, targetExportDir, overrides, missingBytes };
  });
  keepSessionExportOutcome(sessionId, sessionExportOutcome);
  return sessionExportOutcome;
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
  const { store, webContents, sessionId, targetExportDir, options } = sessionExportJob;
  return trackExportRun(
    { kind: "session", sessionId, projectSessions: null },
    webContents,
    async (exportRunReporter) => {
      const projectFolderTopGuard = createProjectFolderTopGuard(store, targetExportDir, options);
      const sessionExportOutcome = await exportSessionInRun(exportRunReporter, sessionExportJob, {
        onWriting: (sessionExportDir) => projectFolderTopGuard.removeOutdatedTop(sessionExportDir),
      });
      if (sessionExportOutcome.kind === "written") await projectFolderTopGuard.restoreTop();
      return sessionExportOutcome;
    },
  );
}
