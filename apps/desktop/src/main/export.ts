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
import { sessionSegments, type ExportSettings, type ProjectStore } from "@feldspur/core";
import {
  baseName,
  buildSessionTranscript,
  canRenderStill,
  compareExport,
  deviceTracksOf,
  exportFingerprint,
  type ExportStatus,
  entryText,
  exportSession,
  methodsSummary,
  type ImageRef,
  montageFormat,
  type MontageFormat,
  mixTrackTitle,
  montagePreview,
  originalsBytes,
  planPieces,
  sessionDataset,
  sessionLevels,
  type ExportFileProgress,
  type MontagePosition,
  type OverlayFrame,
  type OverlayRenderer,
  type OverlayHeader,
  timestamp,
  unpackEnvelope,
  viewerParts,
} from "@feldspur/media";
import { formatTimeOfDay, nowIso } from "@feldspur/core/time";
import {
  EXPORT_CHECK_STEP,
  EXPORT_LEVELS_STEP,
  IPC,
  type ExportCard,
  type OverviewSession,
  type ExportRunResult,
  type SessionTranscriptPreview,
  type ExportChoices,
  type WatchPreview,
} from "../shared/api.ts";
import { checkOriginals } from "./originals.ts";
import { sessionChangeLogCsv } from "./changelog.ts";
import { learnMontageSize, montageSize } from "./montage-size.ts";
import { projectFormat } from "./montage-format.ts";
import { bug, busy, defineErrors, state, type ErrorsOf } from "@feldspur/core/errors";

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
  const b = { aborted: false };
  batch = b;
  return {
    aborted: () => b.aborted,
    end: () => {
      if (batch === b) batch = null;
    },
  };
}

/** Session currently being exported (null = no export). */
export function exportingSession(): string | null {
  return running;
}
/** Sequence number by which a reply from the UI finds its request. */
let nextId = 1;

/** Send progress at most every 100 ms (the checksum reports every MB read), start and end always. */
function throttled(send: (done: number, total: number) => void): (done: number, total: number) => void {
  let last = 0;
  return (done, total) => {
    const now = Date.now();
    if (done !== 0 && done !== total && now - last < 100) return;
    last = now;
    send(done, total);
  };
}
/**
 * Requests to the UI (overlays, stills) still waiting for a reply. Each ends at the latest on cancel, timeout or when
 * the UI reloads or crashes (issue #137); otherwise the export would hang and block every further one until restart.
 */
const pending = new Map<number, { resolve: (v: unknown) => void; reject: (e: unknown) => void }>();
/** How long the UI may take for a chunk of overlays or a still. */
const BRIDGE_TIMEOUT_MS = 120_000;
const RENDERER_EVENTS = ["render-process-gone", "did-start-loading", "destroyed"] as const;

/**
 * Send a request to the UI (`send` gets the number) and wait for its reply. The reply arrives in
 * `registerOverlayBridge`; the counterpart is `onOverlayRequest`/`onStillRequest` in
 * `apps/desktop/src/preload/preload.ts`. `what` names what is expected, for the error message.
 */
function askRenderer<T>(wc: WebContents, signal: AbortSignal, what: string, send: (id: number) => void): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    if (signal.aborted) return reject(signal.reason);
    if (wc.isDestroyed()) return reject(rendererGone());
    const id = nextId++;
    const cleanup = () => {
      pending.delete(id);
      clearTimeout(timer);
      signal.removeEventListener("abort", onAbort);
      for (const ev of RENDERER_EVENTS) wc.off(ev as "destroyed", onGone);
    };
    const fail = (e: unknown) => {
      cleanup();
      reject(e);
    };
    const onAbort = () => fail(signal.reason);
    const onGone = () => fail(rendererGone());
    const timer = setTimeout(
      () => fail(bug("main/export", `The UI did not deliver ${what} within ${BRIDGE_TIMEOUT_MS / 60_000} minutes`)),
      BRIDGE_TIMEOUT_MS,
    );
    pending.set(id, {
      resolve: (v) => {
        cleanup();
        resolve(v as T);
      },
      reject: fail,
    });
    signal.addEventListener("abort", onAbort, { once: true });
    for (const ev of RENDERER_EVENTS) wc.on(ev as "destroyed", onGone);
    send(id);
  });
}

function rendererGone(): Error {
  return E.surfaceGone();
}

/** Has the UI draw an image section as JPEG (ffmpeg cannot read PDF pages). */
function stillVia(wc: WebContents, signal: AbortSignal) {
  return (src: { id: string; fileName: string }, ref: ImageRef) =>
    askRenderer<Buffer | null>(wc, signal, "a still", (id) =>
      wc.send(IPC.stillRequest, id, ref, /\.pdf$/i.test(src.fileName)),
    );
}

/** Accept the UI's replies to `askRenderer`; registered once at startup (`ipc/export.ts`). */
export function registerOverlayBridge(): void {
  ipcMain.on(IPC.stillReply, (_e, id: number, jpeg: Uint8Array | null) => {
    pending.get(id)?.resolve(jpeg ? Buffer.from(jpeg) : null);
  });
  ipcMain.on(IPC.overlayReply, (_e, id: number, pngs: Uint8Array[], err: string | null) => {
    const p = pending.get(id);
    if (!p) return;
    if (err) p.reject(bug("main/export", `Einblendungen: ${err}`));
    else p.resolve(pngs.map((b) => Buffer.from(b)));
  });
}

/** Has the UI draw the overlays, in chunks so the IPC messages stay small. */
function overlayVia(wc: WebContents, signal: AbortSignal): OverlayRenderer {
  const ask = (tl: OverlayHeader, frames: OverlayFrame[], format: MontageFormat) =>
    askRenderer<Buffer[]>(wc, signal, "the overlays", (id) => wc.send(IPC.overlayRequest, id, tl, frames, format));
  return async (tl, frames, format) => {
    const out: Buffer[] = [];
    for (let i = 0; i < frames.length; i += CHUNK) out.push(...(await ask(tl, frames.slice(i, i + CHUNK), format)));
    return out;
  };
}

/** The format that an export with these settings renders. */
const formatOf = (settings: ExportSettings): MontageFormat =>
  montageFormat({ height: settings.videoHeight, fps: settings.videoFps });

/**
 * Real time is the default. Cutting by episodes only happens if the session forms episodes and realtime === false is
 * explicitly requested.
 */
function modeOf(s: ProjectStore, sessionId: string, realtime?: boolean) {
  const episodes = s.getSession(sessionId).episodes;
  return { mode: episodes && realtime === false ? ("episodes" as const) : ("realtime" as const), episodes };
}

/**
 * The montage for viewing in the “Vorschau” (preview) step (issue #131, `Watch.tsx` in the UI): the viewer page in its
 * app version and the playlist for playing from the originals. No video is rendered and no file is read; the waveforms
 * come from the audio analysis, as far as it is available.
 */
export function watchPreview(s: ProjectStore, sessionId: string, realtime?: boolean): WatchPreview {
  const transcript = buildSessionTranscript(s, sessionId, modeOf(s, sessionId, realtime));
  const format = projectFormat(s);
  // Device tracks as in the montage video with “Tonspur je Gerät” (audio track per device): only from two devices with
  // audio.
  const devices = deviceTracksOf(transcript, planPieces(transcript, format.fps));
  const audioTracks = [{ title: mixTrackTitle() }, ...(devices.length >= 2 ? devices : [])];
  const parts = viewerParts(transcript, {
    app: true,
    mediaFileName: "",
    stills: new Map(),
    audioTracks,
    fps: format.fps,
    envelopes: new Map(
      s.listAudioAnalyses(sessionId).map((a) => [a.sourceId, unpackEnvelope(a.envelope, a.envelopeRate)]),
    ),
  });
  const sources = new Map(transcript.input.sources.map((x) => [x.id, x]));
  const trackOf = new Map(audioTracks.flatMap((t, k) => ("deviceId" in t ? [[t.deviceId, k] as const] : [])));
  return {
    css: parts.css,
    body: parts.body,
    plan: montagePreview(transcript, format),
    images: parts.images.map((r) => ({ ...r, pdf: !canRenderStill(sources.get(r.sourceId)!) })),
    origins: parts.origins,
    tracks: Object.fromEntries(
      transcript.input.sources.flatMap((x) =>
        x.deviceId && trackOf.has(x.deviceId) ? [[x.id, trackOf.get(x.deviceId)!]] : [],
      ),
    ),
  };
}

/**
 * Export folder inside the chosen folder `parent`: `<base>`, unless another session of this project has already
 * exported there (same date and same title, or titles that differ only in characters not allowed in file names). Then
 * `<base> (2)`, `<base> (3)` …: the first folder no other session occupies (#230). Case does not matter because macOS
 * and Windows mostly do not distinguish it in file names. If this session has already exported into one of these
 * folders, it stays there even if a lower one has become free.
 */
function exportDir(s: ProjectStore, sessionId: string, parent: string, base: string): string {
  const key = (d: string) => resolve(d).toLowerCase();
  const taken = new Set<string>();
  for (const other of s.listSessions()) {
    const dir = other.id === sessionId ? undefined : s.getExportRecord(other.id)?.dir;
    if (dir) taken.add(key(dir));
  }
  const own = s.getExportRecord(sessionId)?.dir;
  const prefix = key(join(parent, base));
  if (
    own &&
    !taken.has(key(own)) &&
    key(own).startsWith(prefix) &&
    /^(?: \(\d+\))?$/.test(key(own).slice(prefix.length))
  )
    return own;
  for (let n = 1; ; n++) {
    const dir = join(parent, n === 1 ? base : `${base} (${n})`);
    if (!taken.has(key(dir))) return dir;
  }
}

/**
 * Preview in the “Ausgeben” (export) step: the session transcript as it will appear in the .docx, plus duration,
 * episodes and the estimated size of the montage video (`montage-size.ts`). Read-only.
 */
export function previewExport(s: ProjectStore, sessionId: string, realtime?: boolean): SessionTranscriptPreview {
  const transcript = buildSessionTranscript(s, sessionId, modeOf(s, sessionId, realtime));
  return {
    base: baseName(transcript),
    durationMs: transcript.plan.durationMs,
    episodes: transcript.episodes ? transcript.plan.segments.filter((x) => x.kind === "episode").length : 0,
    cards: transcript.episodes ? sessionSegments(transcript.plan).filter((x) => x.kind === "card").length : 0,
    videoBytes: montageSize(transcript, projectFormat(s)),
    originalsBytes: originalsBytes(transcript.input.sources),
    lines: transcript.entries.map(entryText),
    entries: transcript.entries.map((e) => ({
      kind: e.kind,
      stamp: timestamp(e.montageMs),
      timeOfDay: e.timeOfDay,
      head: e.head,
      body: e.body,
    })),
    context: transcript.context.map((c) => ({ key: c.key, head: c.head, details: c.details, body: c.body })),
  };
}

/** Settings as they determine the result (episode cut only if the session forms episodes). */
export function exportSettings(s: ProjectStore, sessionId: string, opts: ExportChoices): ExportSettings {
  // Without a value, the format chosen for the project applies.
  const format = montageFormat({
    height: opts.videoHeight ?? projectFormat(s).height,
    fps: opts.videoFps ?? projectFormat(s).fps,
  });
  return {
    video: opts.video,
    resolve: opts.resolve === true,
    mixAudio: opts.mixAudio !== false,
    realtime: modeOf(s, sessionId, opts.realtime).mode === "realtime",
    // Without video there are no audio tracks: then the setting does not matter.
    deviceTracks: opts.video && opts.deviceTracks !== false,
    // The viewer belongs to the video.
    viewer: opts.video && opts.viewer !== false,
    readme: opts.readme !== false,
    changeLog: opts.changeLog !== false,
    manifest: opts.manifest !== false,
    // On request (issue #206): without an explicit choice, no metadata goes into the folder.
    roCrate: opts.roCrate === true,
    // Off by default (issue #208): the originals of a field day easily reach 40 GB.
    originals: opts.originals === true,
    videoHeight: format.height,
    videoFps: format.fps,
  };
}

/** Last export of the session compared with the current state; null if it has never been exported. */
export function exportStatus(s: ProjectStore, sessionId: string, opts: ExportChoices): ExportStatus | null {
  const record = s.getExportRecord(sessionId);
  return record ? compareExport(s, record, exportSettings(s, sessionId, opts)) : null;
}

/**
 * Project overview (issue #203): per session the key figures and its state. The numbers describe the state in the
 * project. The comparison is with the last export in its own settings: “stale” means something in the session has
 * changed since. A session without an export is described as it would be exported with a montage video.
 */
export function projectOverview(s: ProjectStore): OverviewSession[] {
  return s.listSessions().map((x) => {
    const settings = s.getExportRecord(x.id)?.options ?? exportSettings(s, x.id, { video: true });
    return { ...methodsSummary(s, x.id, settings), place: x.place ?? "" };
  });
}

/**
 * Numbers for the receipt card after the export (issue #192), with the same settings as the export: time span of the
 * montage, sources and devices, lines of the session transcript and the montage ID.
 */
export function exportCard(s: ProjectStore, sessionId: string, opts: Parameters<typeof exportSettings>[2]): ExportCard {
  const settings = exportSettings(s, sessionId, opts);
  const session = s.getSession(sessionId);
  const transcript = buildSessionTranscript(s, sessionId, {
    mode: session.episodes && !settings.realtime ? "episodes" : "realtime",
    episodes: session.episodes,
  });
  const { input } = transcript;
  // Without tail: “to” is the end of the session, not of the video.
  const segments = sessionSegments(transcript.plan);
  const hm = (ms: number) => formatTimeOfDay(ms).slice(0, 5);
  return {
    title: session.title,
    date: session.date,
    place: session.place,
    from: segments.length ? hm(segments[0]!.fromMs) : null,
    to: segments.length ? hm(segments.at(-1)!.toMs) : null,
    sources: input.sources.length,
    // Diary pages do not belong to a device, even if a scanner is entered.
    devices: new Set(input.sources.filter((x) => x.kind !== "diary" && x.deviceId).map((x) => x.deviceId)).size,
    lines: transcript.entries.length,
    montageId: transcript.header.montageId,
  };
}

/**
 * Stay awake during the export (issue #142): the computer does not go to sleep, but the screen may turn off. The UI
 * draws the overlays and would otherwise be throttled when its window is hidden or the screen is off; that is also
 * switched off for the duration of the export. Returns the cleanup.
 */
function keepAwake(wc: WebContents): () => void {
  const blocker = powerSaveBlocker.start("prevent-app-suspension");
  const throttled = wc.isDestroyed() ? null : wc.getBackgroundThrottling();
  if (throttled) wc.setBackgroundThrottling(false);
  return () => {
    if (powerSaveBlocker.isStarted(blocker)) powerSaveBlocker.stop(blocker);
    if (throttled && !wc.isDestroyed()) wc.setBackgroundThrottling(true);
  };
}

/** Folder of the montage caches, one subfolder per session. */
export function montageCacheRoot(): string {
  return join(app.getPath("userData"), "Montage-Zwischenspeicher");
}

/** Cancel the running export, whichever it is: when the app closes. */
export function abortExport(): void {
  if (batch) batch.aborted = true;
  controller?.abort();
}

/** Report progress as long as the window is still there (on closing, the export keeps running briefly). */
function safeSend(wc: WebContents, channel: string, ...args: unknown[]): void {
  if (!wc.isDestroyed()) wc.send(channel, ...args);
}

/** Cancel the running export of this session (nothing else). */
export function cancelExport(sessionId: string): void {
  if (running !== sessionId) return;
  // Whoever cancels in the middle of “Alle Einsätze ausgeben…” (export all sessions) means the whole thing.
  if (batch) batch.aborted = true;
  controller?.abort();
}

/**
 * One export from start to end, into the folder `parent` (already chosen, see `ipc/export.ts`): check originals,
 * measure missing speech levels, record the state, have the files written, record the export. The result tells the UI
 * whether files were written, the export was cancelled or it was stopped because of the check (`ExportRunResult`).
 */
export async function runExport(
  s: ProjectStore,
  wc: WebContents,
  sessionId: string,
  parent: string,
  opts: ExportChoices & {
    /** Line about the software (version, DOI) for the LIESMICH (readme). */
    software?: string;
    /** Feldspur with version and address for the metadata (RO-Crate). */
    softwareRef?: { version: string; url: string };
    /** Deliberately skip findings of the check (missing required files still stop the export). */
    acceptOriginals?: boolean;
    /** Copy of the project file next to the originals (default yes); the project folder stores it once for all. */
    projectFile?: boolean;
  },
): Promise<ExportRunResult> {
  // One export after the other: ffmpeg and the overlays need the whole machine.
  if (running) throw E.exportRunning();
  running = sessionId;
  const ctrl = new AbortController();
  controller = ctrl;
  const sleepAgain = keepAwake(wc);
  try {
    // First step of the export, only after the folder has been chosen (issue #116): check originals with a checksum.
    // For large sessions this takes minutes; the app remembers files already checked. If the check finds something, the
    // person decides; the chosen folder comes back too, so that “Trotzdem ausgeben” (export anyway) does not ask again.
    // Every message goes through sendState so the UI always sees the current step including the file list.
    let last = { step: EXPORT_CHECK_STEP, done: 0, total: 1 };
    let fileList: ExportFileProgress[] | undefined;
    let montageAt: MontagePosition | undefined;
    const sendState = () =>
      safeSend(wc, IPC.exportProgress, {
        sessionId,
        ...last,
        files: fileList,
        montage: last.step === "Montagevideo" ? montageAt : undefined,
      });
    const send = throttled((done: number, total: number) => {
      last = { step: EXPORT_CHECK_STEP, done, total };
      sendState();
    });
    let check;
    try {
      check = await checkOriginals(s, sessionId, { video: opts.video, signal: ctrl.signal, onBytes: send });
    } catch (e) {
      if (ctrl.signal.aborted) return { cancelled: true };
      throw e;
    }
    if (check.blocking.length || (check.warnings.length && !opts.acceptOriginals)) {
      return { originals: check, parent };
    }
    // Measure missing speech levels first: they are part of the export's state (loudness in the video, companion log).
    // Measured only during the export, a fresh export would immediately show as “Veraltet” (stale).
    try {
      await sessionLevels(s, sessionId, {
        measureMissing: opts.video,
        signal: ctrl.signal,
        onProgress: (done, total) => {
          last = { step: EXPORT_LEVELS_STEP, done, total };
          sendState();
        },
      });
    } catch (e) {
      if (ctrl.signal.aborted) return { cancelled: true };
      throw e;
    }
    // State at the start: whatever changes during the export goes into the next one (and makes this one stale).
    const settings = exportSettings(s, sessionId, opts);
    const fingerprint = exportFingerprint(s, sessionId, settings);
    const dir = exportDir(
      s,
      sessionId,
      parent,
      baseName(buildSessionTranscript(s, sessionId, modeOf(s, sessionId, opts.realtime))),
    );
    const previous = s.getExportRecord(sessionId);
    const same = (a: string, b: string) => resolve(a).toLowerCase() === resolve(b).toLowerCase();
    // As soon as files are written into the same folder, the old state no longer holds: if the export fails, is
    // cancelled or the app crashes, half-written files would otherwise lie there under the note “aktuell” (current). If
    // the pre-check already fails, nothing has been written yet: keep the state.
    const r = await exportSession(s, sessionId, dir, {
      signal: ctrl.signal,
      video: opts.video,
      resolve: opts.resolve,
      overlay: overlayVia(wc, ctrl.signal),
      renderImage: stillVia(wc, ctrl.signal),
      audioMix: opts.mixAudio === false ? "main" : "all",
      deviceTracks: opts.deviceTracks !== false,
      viewer: opts.viewer !== false,
      format: formatOf(settings),
      readme: settings.readme,
      software: opts.software,
      // State at the start, like the fingerprint.
      changeLog: settings.changeLog
        ? sessionChangeLogCsv(
            s.history,
            sessionId,
            s.listSources(sessionId).map((x) => x.id),
          )
        : undefined,
      manifest: settings.manifest,
      roCrate: settings.roCrate,
      originals: settings.originals,
      projectFile: opts.projectFile,
      dataset: sessionDataset(s, sessionId),
      softwareRef: opts.softwareRef,
      ...modeOf(s, sessionId, opts.realtime),
      cacheDir: join(montageCacheRoot(), sessionId),
      // Every message carries the file list and the position in the montage (issue #199), so the UI can read the whole
      // state from the last message.
      onProgress: (step, done, total) => {
        last = { step, done, total };
        sendState();
      },
      onFiles: (list) => {
        fileList = list;
        sendState();
      },
      onMontagePosition: (at) => {
        montageAt = at;
      },
      previousFiles: previous && same(previous.dir, dir) ? previous.files : [],
      onWriting: () => {
        const record = s.getExportRecord(sessionId);
        if (record && same(record.dir, dir)) s.deleteExportRecord(sessionId);
      },
    }).catch((e: unknown) => {
      if (ctrl.signal.aborted) return null;
      throw e;
    });
    if (!r) return { cancelled: true };
    // Cannot be undone and is not research data: stored outside the history in the project file.
    s.saveExportRecord({
      sessionId,
      exportedAt: nowIso(),
      dir: r.dir,
      files: r.files,
      durationMs: r.durationMs,
      options: settings,
      fingerprint,
    });
    const mp4 = r.files.find((f) => f.endsWith(".mp4"));
    if (mp4)
      learnMontageSize(
        s,
        sessionId,
        modeOf(s, sessionId, opts.realtime),
        join(r.dir, mp4),
        opts.deviceTracks !== false,
        formatOf(settings),
      );
    return { dir: r.dir, files: r.files.map((f) => join(r.dir, f)), durationMs: r.durationMs };
  } finally {
    sleepAgain();
    running = null;
    controller = null;
  }
}
