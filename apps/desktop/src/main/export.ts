/**
 * Exporting from the app: run one export into the folder chosen in `ipc/export.ts`, report its progress, cancel it.
 *
 * `ipc/export.ts` receives the UI's calls and calls into here. This file keeps track of which
 * export is currently running (only ever one) and connects the parts: the steps before writing, checking the
 * originals and measuring volume levels (`export-preparation.ts`), the export's folder (`export-folder.ts`), montage
 * video, session transcript and companion log from `packages/media` (`exportSession`), the progress for the UI
 * (`export-progress.ts`) and the record of the last export in the project file. Overlays and stills from PDFs are drawn
 * by the UI (`export-renderer-bridge.ts`).
 */
import { join } from "node:path";
import { powerSaveBlocker, type WebContents } from "electron";
import type { ExportSettings, ProjectStore } from "@feldspur/core";
import {
  getBaseName,
  createSessionTranscript,
  getSessionTranscriptOptions,
  exportFingerprint,
  exportSession,
  getSessionDataset,
  type ExportResult,
} from "@feldspur/media";
import { getNowIso } from "@feldspur/core/time";
import type { ExportChoices, ExportRunResult } from "./export-choices.ts";
import { formatSessionChangeLogCsv } from "./changelog.ts";
import { learnMontageSize } from "./montage-size.ts";
import { busy, defineErrors, type ErrorsOf } from "@feldspur/core/errors";
import { getChosenMontageMode, getExportSettings, getMontageFormat } from "./export-settings.ts";
import { askRendererForOverlays, askRendererForStills } from "./export-renderer-bridge.ts";
import { getExportDir, getMontageCacheRoot, isSamePath } from "./export-folder.ts";
import { createExportProgress, type ExportProgressReporter } from "./export-progress.ts";
import { prepareExport } from "./export-preparation.ts";

const E = defineErrors("main/export", {
  exportRunning: busy(),
});
/** Errors from this module; their texts live in `apps/desktop/src/renderer/errors/texts/`. */
export type ExportErrors = ErrorsOf<typeof E>;

/** Session of the running export and the switch for cancelling it; both null while nothing runs. */
let exportingSessionId: string | null = null;
let runningExportController: AbortController | null = null;

/**
 * “Alle Einsätze ausgeben…” (export all sessions) is running (`project-export.ts`): a sequence of single exports.
 * Between two of them none runs briefly, yet neither may the project be switched nor another export be started.
 */
let runningBatch: { aborted: boolean } | null = null;

/** Is an export running? Then do not close without asking. */
export function isExportRunning(): boolean {
  return exportingSessionId !== null || runningBatch !== null;
}

/**
 * Start a sequence of exports. `aborted` says whether it has been cancelled in the meantime (then no further session
 * follows), `end` releases the app again.
 */
export function beginBatch(): { aborted: () => boolean; end: () => void } {
  if (isExportRunning()) throw E.exportRunning();
  const ownBatch = { aborted: false };
  runningBatch = ownBatch;
  return {
    aborted: () => ownBatch.aborted,
    end: () => {
      if (runningBatch === ownBatch) runningBatch = null;
    },
  };
}

/** Session currently being exported (null = no export). */
export function getExportingSessionId(): string | null {
  return exportingSessionId;
}

/**
 * Stay awake during the export (issue #142): the computer does not go to sleep, but the screen may turn off. The UI
 * draws the overlays and would otherwise be throttled when its window is hidden or the screen is off; that is also
 * switched off for the duration of the export. Returns the cleanup.
 */
function keepAwake(webContents: WebContents): () => void {
  const blocker = powerSaveBlocker.start("prevent-app-suspension");
  const wasThrottled = webContents.isDestroyed() ? null : webContents.getBackgroundThrottling();
  if (wasThrottled) webContents.setBackgroundThrottling(false);
  return () => {
    if (powerSaveBlocker.isStarted(blocker)) powerSaveBlocker.stop(blocker);
    if (wasThrottled && !webContents.isDestroyed()) webContents.setBackgroundThrottling(true);
  };
}

/** Cancel the running export, whichever it is: when the app closes. */
export function abortExport(): void {
  if (runningBatch) runningBatch.aborted = true;
  runningExportController?.abort();
}

/** Cancel the running export of this session (nothing else). */
export function cancelExport(sessionId: string): void {
  if (exportingSessionId !== sessionId) return;
  // Whoever cancels in the middle of “Alle Einsätze ausgeben…” (export all sessions) means the whole thing.
  if (runningBatch) runningBatch.aborted = true;
  runningExportController?.abort();
}

/** What `runExport` is given besides the export choices. */
type RunExportOptions = ExportChoices & {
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
};

/**
 * Has `packages/media` write the export's files into `dir` with the state at the start of the export.
 *
 * @returns null if the export was cancelled.
 */
function writeExportFiles(
  store: ProjectStore,
  webContents: WebContents,
  sessionId: string,
  dir: string,
  exportOptions: { settings: ExportSettings; options: RunExportOptions; signal: AbortSignal },
  progress: ExportProgressReporter,
): Promise<Awaited<ReturnType<typeof exportSession>> | null> {
  const { settings, options, signal } = exportOptions;
  const previousExport = store.getExportRecord(sessionId);
  return exportSession(store, sessionId, dir, {
    signal,
    video: options.video,
    resolve: options.resolve,
    overlay: askRendererForOverlays(webContents, signal),
    renderImage: askRendererForStills(webContents, signal),
    audioMix: options.mixAudio === false ? "main" : "all",
    deviceTracks: options.deviceTracks !== false,
    viewer: options.viewer !== false,
    format: getMontageFormat(settings),
    readme: settings.readme,
    software: options.software,
    // State at the start, like the fingerprint.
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
    projectFile: options.projectFile,
    dataset: getSessionDataset(store, sessionId),
    softwareRef: options.softwareRef,
    ...getSessionTranscriptOptions(store, sessionId, getChosenMontageMode(options)),
    cacheDir: join(getMontageCacheRoot(), sessionId),
    onProgress: progress.reportStep,
    onFiles: progress.reportFiles,
    onMontagePosition: progress.noteMontagePosition,
    previousExport: previousExport && isSamePath(previousExport.dir, dir) ? previousExport : undefined,
    rewriteAll: options.rewriteAll,
    // As soon as files are written into the same folder, the old state no longer holds: if the export fails, is
    // cancelled or the app crashes, half-written files would otherwise lie there under the note “aktuell” (current).
    // If the pre-check already fails, nothing has been written yet: keep the state.
    onWriting: () => {
      const lastExport = store.getExportRecord(sessionId);
      if (lastExport && isSamePath(lastExport.dir, dir)) store.deleteExportRecord(sessionId);
    },
  }).catch((error: unknown) => {
    if (signal.aborted) return null;
    throw error;
  });
}

/**
 * Records the written export in the project file with the state at its start, and lets the size estimate learn from
 * the montage video, if there is one.
 */
function saveLastExport(
  store: ProjectStore,
  sessionId: string,
  exportState: {
    settings: ExportSettings;
    options: RunExportOptions;
    fingerprint: ReturnType<typeof exportFingerprint>;
  },
  writtenExport: ExportResult,
): void {
  const { settings, options, fingerprint } = exportState;
  // Cannot be undone and is not research data: stored outside the history in the project file.
  store.saveExportRecord({
    sessionId,
    exportedAt: getNowIso(),
    dir: writtenExport.dir,
    files: writtenExport.files,
    durationMs: writtenExport.durationMs,
    options: settings,
    fingerprint,
    montageId: writtenExport.montageId,
    keptFileKeys: writtenExport.keptFileKeys,
    fileStamps: writtenExport.fileStamps,
  });
  const montageFile = writtenExport.files.find((fileName) => fileName.endsWith(".mp4"));
  if (montageFile)
    learnMontageSize(
      store,
      sessionId,
      getSessionTranscriptOptions(store, sessionId, getChosenMontageMode(options)),
      join(writtenExport.dir, montageFile),
      options.deviceTracks !== false,
      getMontageFormat(settings),
    );
}

/**
 * One export from start to end, into the folder `parentDir` (already chosen, see `ipc/export.ts`): check originals,
 * measure missing volume levels, record the state, have the files written, record the export. The result tells the UI
 * whether files were written, the export was cancelled or it was stopped because of the check (`ExportRunResult`).
 */
export async function runExport(
  store: ProjectStore,
  webContents: WebContents,
  sessionId: string,
  parentDir: string,
  options: RunExportOptions,
): Promise<ExportRunResult> {
  // One export after the other: ffmpeg and the overlays need the whole machine.
  if (exportingSessionId) throw E.exportRunning();
  exportingSessionId = sessionId;
  const exportController = new AbortController();
  runningExportController = exportController;
  const { signal } = exportController;
  const sleepAgain = keepAwake(webContents);
  try {
    const progress = createExportProgress(webContents);
    const stopBeforeWriting = await prepareExport(store, sessionId, parentDir, { options, signal }, progress);
    if (stopBeforeWriting) return stopBeforeWriting;
    // State at the start: whatever changes during the export goes into the next one (and makes this one stale).
    const settings = getExportSettings(store, sessionId, options);
    const fingerprint = exportFingerprint(store, sessionId, settings);
    const sessionTranscriptForName = createSessionTranscript(
      store,
      sessionId,
      getSessionTranscriptOptions(store, sessionId, getChosenMontageMode(options)),
    );
    const dir = getExportDir(store, sessionId, parentDir, getBaseName(sessionTranscriptForName));
    const writtenExport = await writeExportFiles(
      store,
      webContents,
      sessionId,
      dir,
      { settings, options, signal },
      progress,
    );
    if (!writtenExport) return { cancelled: true, exportFiles: progress.getExportFiles() };
    saveLastExport(store, sessionId, { settings, options, fingerprint }, writtenExport);
    return {
      dir: writtenExport.dir,
      files: writtenExport.files.map((fileName) => join(writtenExport.dir, fileName)),
      durationMs: writtenExport.durationMs,
    };
  } finally {
    sleepAgain();
    exportingSessionId = null;
    runningExportController = null;
  }
}
