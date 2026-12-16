/**
 * Exporting from the app: choose a folder, start the export, let the UI draw the overlays.
 *
 * “Ausgeben” (export) step: `ipc/export.ts` receives the UI's calls and calls into here. This file keeps track of which
 * export is currently running (only ever one) and connects the parts: checking the originals (`originals.ts`), montage
 * video, session transcript and companion log from `packages/media` (`exportSession`) and the record of the last export
 * in the project file. Overlays and stills from PDFs are drawn by the UI (`src/renderer/overlay.ts`, `stillRender.ts`);
 * for that, exceptionally, the main process asks the UI (`askRenderer`), not the other way round.
 */
import { join, resolve } from "node:path";
import { app, ipcMain, powerSaveBlocker, type WebContents } from "electron";
import type { ExportSettings, ProjectStore } from "@feldspur/core";
import {
  getBaseName,
  createSessionTranscript,
  compareExport,
  exportFingerprint,
  type ExportStatus,
  exportSession,
  getMethodsSummary,
  type ImageRef,
  toValidMontageFormat,
  type MontageFormat,
  getSessionDataset,
  measureSessionLevels,
  type ExportFileProgress,
  type MontagePosition,
  type OverlayFrame,
  type OverlayRenderer,
  type OverlayHeader,
} from "@feldspur/media";
import { getNowIso } from "@feldspur/core/time";
import {
  EXPORT_CHECK_STEP,
  EXPORT_LEVELS_STEP,
  IPC,
  type OverviewSession,
  type ExportRunResult,
  type ExportChoices,
} from "../shared/api.ts";
import { checkOriginals } from "./originals.ts";
import { formatSessionChangeLogCsv } from "./changelog.ts";
import { learnMontageSize } from "./montage-size.ts";
import { getProjectFormat } from "./montage-format.ts";
import { createBugError, busy, defineErrors, state, type ErrorsOf } from "@feldspur/core/errors";

const E = defineErrors("main/export", {
  exportRunning: busy(),
  surfaceGone: state(),
});
/** Errors from this module; their texts live in `apps/desktop/src/renderer/errors/texts/`. */
export type ExportErrors = ErrorsOf<typeof E>;

/** This many overlays go to the UI in one request. */
const CHUNK = 60;
/** Session of the running export and the switch for cancelling; both null while nothing runs. */
let running: string | null = null;
let controller: AbortController | null = null;

/**
 * “Alle Einsätze ausgeben…” (export all sessions) is running (`project-export.ts`): a sequence of single exports.
 * Between two of them none runs briefly, yet neither may the project be switched nor another export be started.
 */
let batch: { aborted: boolean } | null = null;

/** Is an export running? Then do not close without asking. */
export function exportRunning(): boolean {
  return running !== null || batch !== null;
}

/**
 * Start a sequence of exports. `aborted` says whether it has been cancelled in the meantime (then no further session
 * follows), `end` releases the app again.
 */
export function beginBatch(): { aborted: () => boolean; end: () => void } {
  if (exportRunning()) throw E.exportRunning();
  const ownBatch = { aborted: false };
  batch = ownBatch;
  return {
    aborted: () => ownBatch.aborted,
    end: () => {
      if (batch === ownBatch) batch = null;
    },
  };
}

/** Session currently being exported (null = no export). */
export function getExportingSession(): string | null {
  return running;
}
/** Sequence number by which a reply from the UI finds its request. */
let nextId = 1;

/** Progress goes out at most this often, besides its start and its end. */
const PROGRESS_INTERVAL_MS = 100;

/**
 * Sends progress at most every `PROGRESS_INTERVAL_MS` (the checksum reports every MB read, checking a folder every
 * file), its start and its end always.
 */
export function throttle(send: (done: number, total: number) => void): (done: number, total: number) => void {
  let lastSentAt = 0;
  return (done, total) => {
    const now = Date.now();
    if (done !== 0 && done !== total && now - lastSentAt < PROGRESS_INTERVAL_MS) return;
    lastSentAt = now;
    send(done, total);
  };
}
/**
 * Requests to the UI (overlays, stills) still waiting for a reply. Each ends at the latest on cancel, timeout or when
 * the UI reloads or crashes (issue #137); otherwise the export would hang and block every further one until restart.
 */
const pending = new Map<number, { resolve: (value: unknown) => void; reject: (error: unknown) => void }>();
/** How long the UI may take for a chunk of overlays or a still. */
const BRIDGE_TIMEOUT_MS = 120_000;
const RENDERER_EVENTS = ["render-process-gone", "did-start-loading", "destroyed"] as const;

/**
 * Send a request to the UI (`send` gets the number) and wait for its reply. The reply arrives in
 * `registerOverlayBridge`; the counterpart is `onOverlayRequest`/`onStillRequest` in
 * `apps/desktop/src/preload/preload.ts`. `what` names what is expected, for the error message.
 */
function askRenderer<T>(
  webContents: WebContents,
  signal: AbortSignal,
  what: string,
  send: (id: number) => void,
): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    if (signal.aborted) return reject(signal.reason);
    if (webContents.isDestroyed()) return reject(createRendererGoneError());
    const id = nextId++;
    const cleanUp = () => {
      pending.delete(id);
      clearTimeout(timer);
      signal.removeEventListener("abort", onAbort);
      for (const eventName of RENDERER_EVENTS) webContents.off(eventName as "destroyed", onGone);
    };
    const fail = (error: unknown) => {
      cleanUp();
      reject(error);
    };
    const onAbort = () => fail(signal.reason);
    const onGone = () => fail(createRendererGoneError());
    const timer = setTimeout(
      () =>
        fail(
          createBugError("main/export", `The UI did not deliver ${what} within ${BRIDGE_TIMEOUT_MS / 60_000} minutes`),
        ),
      BRIDGE_TIMEOUT_MS,
    );
    pending.set(id, {
      resolve: (value) => {
        cleanUp();
        resolve(value as T);
      },
      reject: fail,
    });
    signal.addEventListener("abort", onAbort, { once: true });
    for (const eventName of RENDERER_EVENTS) webContents.on(eventName as "destroyed", onGone);
    send(id);
  });
}

function createRendererGoneError(): Error {
  return E.surfaceGone();
}

/** Has the UI draw an image section as JPEG (ffmpeg cannot read PDF pages). */
function askRendererForStills(webContents: WebContents, signal: AbortSignal) {
  return (source: { id: string; fileName: string }, ref: ImageRef) =>
    askRenderer<Buffer | null>(webContents, signal, "a still", (id) =>
      webContents.send(IPC.stillRequest, id, ref, /\.pdf$/i.test(source.fileName)),
    );
}

/** Accept the UI's replies to `askRenderer`; registered once at startup (`ipc/export.ts`). */
export function registerOverlayBridge(): void {
  ipcMain.on(IPC.stillReply, (_event, id: number, jpeg: Uint8Array | null) => {
    pending.get(id)?.resolve(jpeg ? Buffer.from(jpeg) : null);
  });
  ipcMain.on(IPC.overlayReply, (_event, id: number, pngs: Uint8Array[], error: string | null) => {
    const waiting = pending.get(id);
    if (!waiting) return;
    if (error) waiting.reject(createBugError("main/export", `Einblendungen: ${error}`));
    else waiting.resolve(pngs.map((png) => Buffer.from(png)));
  });
}

/** Has the UI draw the overlays, in chunks so the IPC messages stay small. */
function askRendererForOverlays(webContents: WebContents, signal: AbortSignal): OverlayRenderer {
  const ask = (overlayHeader: OverlayHeader, frames: OverlayFrame[], format: MontageFormat) =>
    askRenderer<Buffer[]>(webContents, signal, "the overlays", (id) =>
      webContents.send(IPC.overlayRequest, id, overlayHeader, frames, format),
    );
  return async (overlayHeader, frames, format) => {
    const out: Buffer[] = [];
    for (let chunkStart = 0; chunkStart < frames.length; chunkStart += CHUNK)
      out.push(...(await ask(overlayHeader, frames.slice(chunkStart, chunkStart + CHUNK), format)));
    return out;
  };
}

/** The format that an export with these settings renders. */
const formatOf = (settings: ExportSettings): MontageFormat =>
  toValidMontageFormat({ height: settings.videoHeight, fps: settings.videoFps });

/**
 * Real time is the default. Cutting by episodes only happens if the session forms episodes and realtime === false is
 * explicitly requested.
 */
export function getExportMode(store: ProjectStore, sessionId: string, realtime?: boolean) {
  const episodes = store.getSession(sessionId).episodes;
  return { mode: episodes && realtime === false ? ("episodes" as const) : ("realtime" as const), episodes };
}

/**
 * Export folder inside the chosen folder `parent`: `<base>`, unless another session of this project has already
 * exported there (same date and same title, or titles that differ only in characters not allowed in file names). Then
 * `<base> (2)`, `<base> (3)` …: the first folder no other session occupies (#230). Case does not matter because macOS
 * and Windows mostly do not distinguish it in file names. If this session has already exported into one of these
 * folders, it stays there even if a lower one has become free.
 */
function exportDir(store: ProjectStore, sessionId: string, parent: string, base: string): string {
  const toFolderKey = (dir: string) => resolve(dir).toLowerCase();
  const taken = new Set<string>();
  for (const other of store.listSessions()) {
    const dir = other.id === sessionId ? undefined : store.getExportRecord(other.id)?.dir;
    if (dir) taken.add(toFolderKey(dir));
  }
  const own = store.getExportRecord(sessionId)?.dir;
  const prefix = toFolderKey(join(parent, base));
  if (
    own &&
    !taken.has(toFolderKey(own)) &&
    toFolderKey(own).startsWith(prefix) &&
    /^(?: \(\d+\))?$/.test(toFolderKey(own).slice(prefix.length))
  )
    return own;
  for (let attempt = 1; ; attempt++) {
    const dir = join(parent, attempt === 1 ? base : `${base} (${attempt})`);
    if (!taken.has(toFolderKey(dir))) return dir;
  }
}

/** Settings as they determine the result (episode cut only if the session forms episodes). */
export function exportSettings(store: ProjectStore, sessionId: string, options: ExportChoices): ExportSettings {
  // Without a value, the format chosen for the project applies.
  const format = toValidMontageFormat({
    height: options.videoHeight ?? getProjectFormat(store).height,
    fps: options.videoFps ?? getProjectFormat(store).fps,
  });
  return {
    video: options.video,
    resolve: options.resolve === true,
    mixAudio: options.mixAudio !== false,
    realtime: getExportMode(store, sessionId, options.realtime).mode === "realtime",
    // Without video there are no audio tracks: then the setting does not matter.
    deviceTracks: options.video && options.deviceTracks !== false,
    // The viewer belongs to the video.
    viewer: options.video && options.viewer !== false,
    readme: options.readme !== false,
    changeLog: options.changeLog !== false,
    manifest: options.manifest !== false,
    // On request (issue #206): without an explicit choice, no metadata goes into the folder.
    roCrate: options.roCrate === true,
    // Off by default (issue #208): the originals of a field day easily reach 40 GB.
    originals: options.originals === true,
    videoHeight: format.height,
    videoFps: format.fps,
  };
}

/** Last export of the session compared with the current state; null if it has never been exported. */
export function exportStatus(store: ProjectStore, sessionId: string, options: ExportChoices): ExportStatus | null {
  const lastExport = store.getExportRecord(sessionId);
  return lastExport ? compareExport(store, lastExport, exportSettings(store, sessionId, options)) : null;
}

/**
 * Project overview (issue #203): per session the key figures and its state. The numbers describe the state in the
 * project. The comparison is with the last export in its own settings: “stale” means something in the session has
 * changed since. A session without an export is described as it would be exported with a montage video.
 */
export function getProjectOverview(store: ProjectStore): OverviewSession[] {
  return store.listSessions().map((session) => {
    const settings = store.getExportRecord(session.id)?.options ?? exportSettings(store, session.id, { video: true });
    return { ...getMethodsSummary(store, session.id, settings), place: session.place ?? "" };
  });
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
  if (batch) batch.aborted = true;
  controller?.abort();
}

/** Report progress as long as the window is still there (on closing, the export keeps running briefly). */
function sendSafely(webContents: WebContents, channel: string, ...args: unknown[]): void {
  if (!webContents.isDestroyed()) webContents.send(channel, ...args);
}

/** Cancel the running export of this session (nothing else). */
export function cancelExport(sessionId: string): void {
  if (running !== sessionId) return;
  // Whoever cancels in the middle of “Alle Einsätze ausgeben…” (export all sessions) means the whole thing.
  if (batch) batch.aborted = true;
  controller?.abort();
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
  let lastStep = { step: EXPORT_CHECK_STEP, done: 0, total: 1 };
  let fileList: ExportFileProgress[] | undefined;
  let montagePosition: MontagePosition | undefined;
  const sendState = () =>
    sendSafely(webContents, IPC.exportProgress, {
      sessionId,
      ...lastStep,
      files: fileList,
      montage: lastStep.step === "Montagevideo" ? montagePosition : undefined,
    });
  return {
    reportStep: (step: string, done: number, total: number) => {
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
    format: formatOf(settings),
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
 * One export from start to end, into the folder `parent` (already chosen, see `ipc/export.ts`): check originals,
 * measure missing volume levels, record the state, have the files written, record the export. The result tells the UI
 * whether files were written, the export was cancelled or it was stopped because of the check (`ExportRunResult`).
 */
export async function runExport(
  store: ProjectStore,
  webContents: WebContents,
  sessionId: string,
  parent: string,
  options: RunExportOptions,
): Promise<ExportRunResult> {
  // One export after the other: ffmpeg and the overlays need the whole machine.
  if (running) throw E.exportRunning();
  running = sessionId;
  const exportController = new AbortController();
  controller = exportController;
  const { signal } = exportController;
  const sleepAgain = keepAwake(webContents);
  try {
    const progress = createExportProgress(webContents, sessionId);
    // First step of the export, only after the folder has been chosen (issue #116): check originals with a checksum.
    // For large sessions this takes minutes; the app remembers files already checked. If the check finds something,
    // the person decides; the chosen folder comes back too, so that “Trotzdem ausgeben” (export anyway) does not ask
    // again.
    const reportCheckedBytes = throttle((done, total) => progress.reportStep(EXPORT_CHECK_STEP, done, total));
    const originalsCheck = await runUnlessCancelled(
      signal,
      checkOriginals(store, sessionId, { video: options.video, signal, onBytes: reportCheckedBytes }),
    );
    if (!originalsCheck) return { cancelled: true };
    if (originalsCheck.blocking.length || (originalsCheck.warnings.length && !options.acceptOriginals))
      return { originals: originalsCheck, parent };
    // Measure missing volume levels first: they are part of the export's state (loudness in the video, companion log).
    // Measured only during the export, a fresh export would immediately show as “Veraltet” (stale).
    const levelsMeasured = await runUnlessCancelled(
      signal,
      measureSessionLevels(store, sessionId, {
        measureMissing: options.video,
        signal,
        onProgress: (done, total) => progress.reportStep(EXPORT_LEVELS_STEP, done, total),
      }).then(() => true),
    );
    if (!levelsMeasured) return { cancelled: true };
    // State at the start: whatever changes during the export goes into the next one (and makes this one stale).
    const settings = exportSettings(store, sessionId, options);
    const fingerprint = exportFingerprint(store, sessionId, settings);
    const transcriptForName = createSessionTranscript(
      store,
      sessionId,
      getExportMode(store, sessionId, options.realtime),
    );
    const dir = exportDir(store, sessionId, parent, getBaseName(transcriptForName));
    const writtenExport = await writeExportFiles(
      store,
      webContents,
      sessionId,
      dir,
      { settings, options, signal },
      progress,
    );
    if (!writtenExport) return { cancelled: true };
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
        formatOf(settings),
      );
    return {
      dir: writtenExport.dir,
      files: writtenExport.files.map((fileName) => join(writtenExport.dir, fileName)),
      durationMs: writtenExport.durationMs,
    };
  } finally {
    sleepAgain();
    running = null;
    controller = null;
  }
}
