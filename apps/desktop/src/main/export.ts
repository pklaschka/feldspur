/**
 * Exporting a session from the app: into its folder inside the output folder, as the running export
 * (`export-run.ts`), with every way it can end as an answer.
 *
 * `ipc/export.ts` receives the UI's calls and calls `runSessionExport`; an export of all sessions (`project-export.ts`)
 * calls `exportSessionInRun` once per session. This file connects the parts: the steps before writing
 * (`export-preparation.ts`), the session's folder (`export-folder.ts`), montage video, session transcript and companion
 * log from `packages/media` (`exportSession`), the progress (`export-progress.ts`), the record of the last export in
 * the project file (`export-record.ts`) and the estimates that learn from it. Overlays and stills from PDFs are drawn
 * by the UI (`export-renderer-bridge.ts`).
 */
import { statfsSync } from "node:fs";
import { join } from "node:path";
import type { WebContents } from "electron";
import type { ExportSettings, ProjectStore } from "@feldspur/core";
import {
  getBaseName,
  createSessionTranscript,
  getSessionTranscriptOptions,
  exportFingerprint,
  exportSession,
  getSessionDataset,
  log,
  planExportFiles,
  type ExportFileProgress,
  type ExportResult,
} from "@feldspur/media";
import { toFeldspurError, toWire, type FeldspurError } from "@feldspur/core/errors";
import type { SessionOutputOutcome } from "../shared/api.ts";
import { formatSessionChangeLogCsv } from "./changelog.ts";
import { learnMontageRenderDuration } from "./export-duration.ts";
import { getExportDir, getMontageCacheRoot, requireOutputDir } from "./export-folder.ts";
import { countOriginalsCheck, prepareExport } from "./export-preparation.ts";
import { createExportProgress, WHOLE_OUTPUT_RUN, type OutputRunStretch } from "./export-progress.ts";
import { createExportRecordKeeper } from "./export-record.ts";
import { askRendererForOverlays, askRendererForStills } from "./export-renderer-bridge.ts";
import {
  forgetSessionOutputOutcome,
  keepSessionOutputOutcome,
  trackOutputRun,
  type OutputRunReporter,
} from "./export-run.ts";
import { getChosenMontageMode, getExportSettings, getMontageFormat } from "./export-settings.ts";
import { getExportWorkload } from "./export-workload.ts";
import { estimateMontageSize, learnMontageSize } from "./montage-size.ts";
import { createSharedTopKeeper } from "./project-export-folder.ts";

/** What the export of a session is given besides the session and the folder. */
export interface SessionExportOptions {
  /** The project's defaults, or them with a one-off deviation. */
  settings: ExportSettings;
  /** Line about the software (version, DOI) for the LIESMICH (readme). */
  software?: string;
  /** Feldspur with version and address for the metadata (RO-Crate). */
  softwareRef?: { version: string; url: string };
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
  /** The output folder; the session gets a subfolder in it. */
  parentDir: string;
  options: SessionExportOptions;
}

/** What an export of a session does beyond its own folder, and which part of the run it is. */
interface SessionExportSurroundings {
  runStretch?: OutputRunStretch;
  /** The session's folder, right before the first file is written. */
  onWriting?: (sessionOutputDir: string) => void;
}

/** The persons entered as present in the field at the session (= „Dabei waren“). */
function getPresentPersons(store: ProjectStore, sessionId: string) {
  const sessionIdsByPerson = store.getPresentSessionIdsByPerson();
  return store.listPersons().filter((person) => sessionIdsByPerson.get(person.id)?.includes(sessionId));
}

/** What the exporter in `packages/media` is told to write for these settings, with the state at the start. */
function getExportContents(store: ProjectStore, sessionId: string, settings: ExportSettings) {
  return {
    video: settings.video,
    resolve: settings.resolve,
    audioMix: settings.mixAudio ? ("all" as const) : ("main" as const),
    deviceTracks: settings.deviceTracks,
    viewer: settings.viewer,
    format: getMontageFormat(settings),
    readme: settings.readme,
    changeLog: settings.changeLog
      ? formatSessionChangeLogCsv(
          store.history,
          sessionId,
          store.listSources(sessionId).map((source) => source.id),
        )
      : undefined,
    manifest: settings.manifest,
    roCrate: settings.roCrate,
    originals: settings.originals,
    dataset: getSessionDataset(store, sessionId),
    presentPersons: getPresentPersons(store, sessionId),
    ...getSessionTranscriptOptions(store, sessionId, getChosenMontageMode(settings)),
  };
}

/** Lets the estimates of size and duration learn from a montage video that was just rendered. */
function learnFromMontageVideo(
  store: ProjectStore,
  sessionId: string,
  settings: ExportSettings,
  exportResult: ExportResult,
): void {
  const montageFormat = getMontageFormat(settings);
  const montageFileName = exportResult.files.find((fileName) => fileName.endsWith(".mp4"));
  if (montageFileName)
    learnMontageSize(
      store,
      sessionId,
      getSessionTranscriptOptions(store, sessionId, getChosenMontageMode(settings)),
      join(exportResult.dir, montageFileName),
      settings.deviceTracks,
      montageFormat,
    );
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
  outputRunReporter: OutputRunReporter,
  { store, webContents, sessionId, parentDir, options }: SessionExportJob,
  { runStretch = WHOLE_OUTPUT_RUN, onWriting }: SessionExportSurroundings,
  noteExportFiles: (getExportFiles: () => ExportFileProgress[]) => void,
): Promise<SessionOutputOutcome> {
  const { signal, changeOutputRun } = outputRunReporter;
  const startedEpochMs = Date.now();
  requireOutputDir(parentDir);
  const settings = getExportSettings(store, sessionId, options.settings);
  const montageOptions = getSessionTranscriptOptions(store, sessionId, getChosenMontageMode(settings));
  const plannedTranscript = createSessionTranscript(store, sessionId, montageOptions);
  const plannedExportFiles = planExportFiles(store, sessionId, {
    settings,
    lastExport: store.getExportRecord(sessionId),
    sessionOutputDir: getExportDir(store, sessionId, parentDir, getBaseName(plannedTranscript)),
  });
  const exportWorkload = getExportWorkload(plannedTranscript, settings, plannedExportFiles, options.rewriteAll);
  const progress = createExportProgress(outputRunReporter, exportWorkload, runStretch);
  noteExportFiles(progress.getExportFiles);
  const { originalsCheck, isHeld } = await prepareExport(
    store,
    sessionId,
    { video: settings.video, acceptOriginals: options.acceptOriginals === true, signal },
    progress,
  );
  const originalsCheckCounts = countOriginalsCheck(originalsCheck);
  if (isHeld) return { kind: "held", originalsCheck, parentDir };
  changeOutputRun({ originalsCheckCounts });
  // State at the start: whatever changes during the export goes into the next one (and makes this one stale).
  const sessionTranscript = createSessionTranscript(store, sessionId, montageOptions);
  const dir = getExportDir(store, sessionId, parentDir, getBaseName(sessionTranscript));
  const recordKeeper = createExportRecordKeeper(store, {
    sessionId,
    dir,
    settings,
    fingerprint: exportFingerprint(store, sessionId, settings),
    montageId: sessionTranscript.header.montageId,
    montageDurationMs: sessionTranscript.plan.durationMs,
  });
  const exportResult = await exportSession(store, sessionId, dir, {
    ...getExportContents(store, sessionId, settings),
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
    previousExport: recordKeeper.previousExport ?? undefined,
    rewriteAll: options.rewriteAll,
    onWriting: () => {
      recordKeeper.noteWriting();
      onWriting?.(dir);
    },
    onFolderStateChange: recordKeeper.noteFolderState,
  });
  const tookDurationMs = Date.now() - startedEpochMs;
  recordKeeper.saveFinished(exportResult, tookDurationMs);
  const isMontageVideoKept = progress
    .getExportFiles()
    .some((exportFile) => exportFile.kind === "montageVideo" && exportFile.state === "kept");
  if (settings.video && !isMontageVideoKept) learnFromMontageVideo(store, sessionId, settings, exportResult);
  return { kind: "written", dir: exportResult.dir, tookDurationMs, originalsCheckCounts };
}

/** Room for the montage video beyond its estimate, as the check before writing leaves it (`media/export.ts`). */
const MONTAGE_VIDEO_SPACE_FACTOR = 1.15;

/**
 * How much space is missing for an export that stopped for lack of it, in bytes.
 *
 * @param exportFiles The files of the export with their state when it stopped.
 * @returns null if the error is about something else, or if nothing useful can be said.
 */
function getMissingBytes(
  error: FeldspurError,
  { store, sessionId, parentDir, options }: SessionExportJob,
  exportFiles: readonly ExportFileProgress[],
): number | null {
  if (error.code === "media/export.notEnoughSpace") {
    const { missingBytes } = error.params as { missingBytes?: unknown };
    return typeof missingBytes === "number" ? missingBytes : null;
  }
  // The disk filled up although the check before had found enough: what the montage video still needed, less what is
  // free now that its unfinished file is gone.
  if (error.code !== "media/write-check.diskFull") return null;
  const isMontageVideoOpen = exportFiles.some(
    ({ kind, state }) => kind === "montageVideo" && state !== "done" && state !== "kept",
  );
  if (!isMontageVideoOpen) return null;
  try {
    const settings = getExportSettings(store, sessionId, options.settings);
    const montageOptions = getSessionTranscriptOptions(store, sessionId, getChosenMontageMode(settings));
    const estimate = estimateMontageSize(
      createSessionTranscript(store, sessionId, montageOptions),
      getMontageFormat(settings),
    );
    const montageVideoBytes = estimate.video + (settings.deviceTracks ? estimate.deviceTracks : 0);
    const { bavail, bsize } = statfsSync(parentDir);
    const missingBytes = Math.round(montageVideoBytes * MONTAGE_VIDEO_SPACE_FACTOR - bavail * bsize);
    return missingBytes > 0 ? missingBytes : null;
  } catch {
    return null;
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
 * however it ends is the answer, and it is kept for a window that asks later (`getSessionOutputOutcome`).
 *
 * @param surroundings Which part of the run it is, and what else is due before the first file is written.
 */
export async function exportSessionInRun(
  outputRunReporter: OutputRunReporter,
  sessionExportJob: SessionExportJob,
  surroundings: SessionExportSurroundings = {},
): Promise<SessionOutputOutcome> {
  const { sessionId, parentDir } = sessionExportJob;
  const { signal, changeOutputRun } = outputRunReporter;
  let getExportFiles = (): ExportFileProgress[] => [];
  forgetSessionOutputOutcome(sessionId);
  changeOutputRun({ sessionId, exportProgress: null, originalsCheckCounts: null });
  const sessionOutputOutcome = await writeSessionExport(
    outputRunReporter,
    sessionExportJob,
    surroundings,
    (getFiles) => (getExportFiles = getFiles),
  ).catch((failure: unknown): SessionOutputOutcome => {
    if (signal.aborted) return { kind: "cancelled", exportFiles: getExportFilesAtEnd(getExportFiles(), "pending") };
    const error = toFeldspurError(failure, "main/export");
    log("export", `failed: ${error.code}`);
    const exportFiles = getExportFilesAtEnd(getExportFiles(), "failed");
    const missingBytes = getMissingBytes(error, sessionExportJob, exportFiles);
    return { kind: "failed", error: toWire(error), exportFiles, parentDir, missingBytes };
  });
  keepSessionOutputOutcome(sessionId, sessionOutputOutcome);
  return sessionOutputOutcome;
}

/**
 * Exports one session as the running export. If the output folder holds the shared LIESMICH (readme) of an earlier
 * export of all sessions, that is taken away before the first file changes, and written anew if afterwards every
 * session in the folder is current again.
 *
 * @returns How it ended, also when it failed.
 * @throws `main/export-run.exportRunning` while another export runs.
 */
export async function runSessionExport(sessionExportJob: SessionExportJob): Promise<SessionOutputOutcome> {
  const { store, webContents, sessionId, parentDir, options } = sessionExportJob;
  return trackOutputRun(
    { kind: "session", sessionId, projectSessions: null },
    webContents,
    async (outputRunReporter) => {
      const sharedTopKeeper = createSharedTopKeeper(store, parentDir, options);
      const sessionOutputOutcome = await exportSessionInRun(outputRunReporter, sessionExportJob, {
        onWriting: (sessionOutputDir) => sharedTopKeeper.removeOutdatedTop(sessionOutputDir),
      });
      if (sessionOutputOutcome.kind === "written") await sharedTopKeeper.restoreTop();
      return sessionOutputOutcome;
    },
  );
}
