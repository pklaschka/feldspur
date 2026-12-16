/**
 * Exporting from the app: run one export into the folder chosen in `ipc/export.ts`, report its progress, cancel it.
 *
 * `ipc/export.ts` receives the UI's calls and calls into here. This file keeps track of which
 * export is currently running (only ever one) and connects the parts: checking the originals (`originals.ts`), montage
 * video, session transcript and companion log from `packages/media` (`exportSession`) and the record of the last export
 * in the project file. Overlays and stills from PDFs are drawn by the UI (`export-renderer-bridge.ts`).
 */
import { join, resolve } from "node:path";
import { app, powerSaveBlocker, type WebContents } from "electron";
import type { ExportSettings, ProjectStore } from "@feldspur/core";
import {
  getBaseName,
  createSessionTranscript,
  exportFingerprint,
  exportSession,
  getSessionDataset,
  getSessionAppliedVolumes,
  type ExportFileProgress,
  type ExportStep,
  type MontagePosition,
} from "@feldspur/media";
import { getNowIso, toMilliseconds } from "@feldspur/core/time";
import { IPC, type ExportRunResult, type ExportChoices } from "../shared/api.ts";
import { checkOriginals } from "./originals.ts";
import { formatSessionChangeLogCsv } from "./changelog.ts";
import { learnMontageSize } from "./montage-size.ts";
import { busy, defineErrors, type ErrorsOf } from "@feldspur/core/errors";
import { getExportSettings, getExportMode, getMontageFormat } from "./export-settings.ts";
import { askRendererForOverlays, askRendererForStills } from "./export-renderer-bridge.ts";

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

/** Progress goes out at most this often, besides its start and its end. */
const PROGRESS_INTERVAL_DURATION_MS = toMilliseconds({ milliseconds: 100 });

/**
 * Sends progress at most every `PROGRESS_INTERVAL_DURATION_MS` (the checksum reports every MB read, checking a folder
 * every file), its start and its end always.
 */
export function throttleProgress(send: (done: number, total: number) => void): (done: number, total: number) => void {
  let lastSentEpochMs = 0;
  return (done, total) => {
    const nowEpochMs = Date.now();
    if (done !== 0 && done !== total && nowEpochMs - lastSentEpochMs < PROGRESS_INTERVAL_DURATION_MS) return;
    lastSentEpochMs = nowEpochMs;
    send(done, total);
  };
}

/**
 * Export folder inside the chosen folder `parentDir`: `<baseName>`, unless another session of this project has already
 * exported there (same date and same title, or titles that differ only in characters not allowed in file names). Then
 * `<baseName> (2)`, `<baseName> (3)` …: the first folder no other session occupies (#230). Case does not matter because
 * macOS and Windows mostly do not distinguish it in file names. If this session has already exported into one of these
 * folders, it stays there even if a lower one has become free.
 */
function getExportDir(store: ProjectStore, sessionId: string, parentDir: string, baseName: string): string {
  const toFolderKey = (dir: string) => resolve(dir).toLowerCase();
  const takenFolderKeys = new Set<string>();
  for (const otherSession of store.listSessions()) {
    const otherDir = otherSession.id === sessionId ? undefined : store.getExportRecord(otherSession.id)?.dir;
    if (otherDir) takenFolderKeys.add(toFolderKey(otherDir));
  }
  const ownDir = store.getExportRecord(sessionId)?.dir;
  const baseFolderKey = toFolderKey(join(parentDir, baseName));
  if (
    ownDir &&
    !takenFolderKeys.has(toFolderKey(ownDir)) &&
    toFolderKey(ownDir).startsWith(baseFolderKey) &&
    /^(?: \(\d+\))?$/.test(toFolderKey(ownDir).slice(baseFolderKey.length))
  )
    return ownDir;
  for (let attempt = 1; ; attempt++) {
    const dir = join(parentDir, attempt === 1 ? baseName : `${baseName} (${attempt})`);
    if (!takenFolderKeys.has(toFolderKey(dir))) return dir;
  }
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

/** Folder of the montage caches, one subfolder per session. */
export function getMontageCacheRoot(): string {
  return join(app.getPath("userData"), "Montage-Zwischenspeicher");
}

/** Cancel the running export, whichever it is: when the app closes. */
export function abortExport(): void {
  if (runningBatch) runningBatch.aborted = true;
  runningExportController?.abort();
}

/** Report progress as long as the window is still there (on closing, the export keeps running briefly). */
function sendSafely(webContents: WebContents, channel: string, ...args: unknown[]): void {
  if (!webContents.isDestroyed()) webContents.send(channel, ...args);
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
  /** Copy of the project file next to the originals (default yes); the project folder stores it once for all. */
  projectFile?: boolean;
};

/**
 * The progress of one export as the UI reads it: every message carries the current step, the file list and the
 * position in the montage (issue #199), so the UI can read the whole state from the last message.
 */
function createExportProgress(webContents: WebContents, sessionId: string) {
  let lastStep: { step: ExportStep; done: number; total: number } = { step: "originalsCheck", done: 0, total: 1 };
  let fileList: ExportFileProgress[] | undefined;
  let montagePosition: MontagePosition | undefined;
  const sendState = () =>
    sendSafely(webContents, IPC.exportProgress, {
      sessionId,
      ...lastStep,
      files: fileList,
      montage: lastStep.step === "montageVideo" ? montagePosition : undefined,
    });
  return {
    reportStep: (step: ExportStep, done: number, total: number) => {
      lastStep = { step, done, total };
      sendState();
    },
    reportFiles: (files: ExportFileProgress[]) => {
      fileList = files;
      sendState();
    },
    /** Kept for the next message; on its own it sends nothing. */
    noteMontagePosition: (position: MontagePosition) => {
      montagePosition = position;
    },
  };
}

/** The progress of one export (`createExportProgress`). */
type ExportProgressReporter = ReturnType<typeof createExportProgress>;

/** Runs one step before writing; a cancel during it ends the export as cancelled. */
async function runUnlessCancelled<T>(signal: AbortSignal, step: Promise<T>): Promise<T | null> {
  try {
    return await step;
  } catch (error) {
    if (signal.aborted) return null;
    throw error;
  }
}

/** Whether two paths name the same folder, regardless of case (macOS and Windows mostly do not distinguish it). */
const isSameDir = (pathA: string, pathB: string) => resolve(pathA).toLowerCase() === resolve(pathB).toLowerCase();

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
    ...getExportMode(store, sessionId, options.realtime),
    cacheDir: join(getMontageCacheRoot(), sessionId),
    onProgress: progress.reportStep,
    onFiles: progress.reportFiles,
    onMontagePosition: progress.noteMontagePosition,
    previousFiles: previousExport && isSameDir(previousExport.dir, dir) ? previousExport.files : [],
    // As soon as files are written into the same folder, the old state no longer holds: if the export fails, is
    // cancelled or the app crashes, half-written files would otherwise lie there under the note “aktuell” (current).
    // If the pre-check already fails, nothing has been written yet: keep the state.
    onWriting: () => {
      const lastExport = store.getExportRecord(sessionId);
      if (lastExport && isSameDir(lastExport.dir, dir)) store.deleteExportRecord(sessionId);
    },
  }).catch((error: unknown) => {
    if (signal.aborted) return null;
    throw error;
  });
}

/**
 * The steps before writing: check the originals, then measure missing volume levels.
 *
 * @returns what ends the export before writing (cancelled, or findings of the check for the person to decide on), or
 *   null if the files may be written.
 */
async function prepareExport(
  store: ProjectStore,
  sessionId: string,
  parentDir: string,
  exportOptions: { options: RunExportOptions; signal: AbortSignal },
  progress: ExportProgressReporter,
): Promise<ExportRunResult | null> {
  const { options, signal } = exportOptions;
  // First step of the export, only after the folder has been chosen (issue #116): check originals with a checksum.
  // For large sessions this takes minutes; the app remembers files already checked. If the check finds something,
  // the person decides; the chosen folder comes back too, so that “Trotzdem ausgeben” (export anyway) does not ask
  // again.
  const reportCheckedBytes = throttleProgress((done, total) => progress.reportStep("originalsCheck", done, total));
  const originalsCheck = await runUnlessCancelled(
    signal,
    checkOriginals(store, sessionId, { video: options.video, signal, onBytes: reportCheckedBytes }),
  );
  if (!originalsCheck) return { cancelled: true };
  if (originalsCheck.blocking.length || (originalsCheck.warnings.length && !options.acceptOriginals))
    return { originals: originalsCheck, parentDir };
  // Measure missing volume levels first: they are part of the export's state (loudness in the video, companion log).
  // Measured only during the export, a fresh export would immediately show as “Veraltet” (stale).
  const volumeLevelsMeasured = await runUnlessCancelled(
    signal,
    getSessionAppliedVolumes(store, sessionId, {
      measureMissing: options.video,
      signal,
      onProgress: (done, total) => progress.reportStep("volumeLevelMeasurement", done, total),
    }).then(() => true),
  );
  return volumeLevelsMeasured ? null : { cancelled: true };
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
  writtenExport: { dir: string; files: string[]; durationMs: number },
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
  });
  const montageFile = writtenExport.files.find((fileName) => fileName.endsWith(".mp4"));
  if (montageFile)
    learnMontageSize(
      store,
      sessionId,
      getExportMode(store, sessionId, options.realtime),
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
    const progress = createExportProgress(webContents, sessionId);
    const stopBeforeWriting = await prepareExport(store, sessionId, parentDir, { options, signal }, progress);
    if (stopBeforeWriting) return stopBeforeWriting;
    // State at the start: whatever changes during the export goes into the next one (and makes this one stale).
    const settings = getExportSettings(store, sessionId, options);
    const fingerprint = exportFingerprint(store, sessionId, settings);
    const transcriptForName = createSessionTranscript(
      store,
      sessionId,
      getExportMode(store, sessionId, options.realtime),
    );
    const dir = getExportDir(store, sessionId, parentDir, getBaseName(transcriptForName));
    const writtenExport = await writeExportFiles(
      store,
      webContents,
      sessionId,
      dir,
      { settings, options, signal },
      progress,
    );
    if (!writtenExport) return { cancelled: true };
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
