/**
 * Ausgeben aus der App: Ordner wählen, Export anstoßen, Einblendungen von der Oberfläche zeichnen lassen.
 *
 * Schritt „Ausgeben“: `ipc/export.ts` nimmt die Aufrufe der Oberfläche an und ruft hierher. Diese Datei hält fest,
 * welche Ausgabe gerade läuft (immer nur eine), und verbindet die Teile: Prüfung der Originale (`originals.ts`),
 * Montagevideo, Einsatztranskript und Begleitprotokoll aus `packages/media` (`exportSession`) und den Vermerk über die
 * letzte Ausgabe in der Projektdatei. Einblendungen und Standbilder aus PDF zeichnet die Oberfläche
 * (`src/renderer/overlay.ts`, `stillRender.ts`); dafür fragt hier ausnahmsweise der Hauptprozess die Oberfläche
 * (`askRenderer`), nicht umgekehrt.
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
import { formatClock, nowIso } from "@feldspur/core/time";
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
/** Fehler aus diesem Modul; die Texte dazu stehen in `apps/desktop/src/renderer/errors/texts/`. */
export type ExportErrors = ErrorsOf<typeof E>;

/** So viele Einblendungen gehen in einer Anfrage an die Oberfläche. */
const CHUNK = 60;
/** Einsatz der laufenden Ausgabe und der Schalter zum Abbrechen; beide null, solange nichts läuft. */
let running: string | null = null;
let controller: AbortController | null = null;

/**
 * „Alle Einsätze ausgeben…“ läuft (`project-export.ts`): eine Folge einzelner Ausgaben. Zwischen zweien läuft kurz
 * keine, trotzdem darf weder das Projekt gewechselt noch eine andere Ausgabe begonnen werden.
 */
let batch: { aborted: boolean } | null = null;

/** Läuft gerade eine Ausgabe? Dann nicht schließen, ohne zu fragen. */
export function exportRunning(): boolean {
  return running !== null || batch !== null;
}

/**
 * Eine Folge von Ausgaben beginnen. `aborted` sagt, ob inzwischen abgebrochen wurde (dann folgt kein weiterer
 * Einsatz), `end` gibt die App wieder frei.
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

/** Einsatz, für den gerade ausgegeben wird (null = keine Ausgabe). */
export function exportingSession(): string | null {
  return running;
}
/** Laufende Nummer, über die eine Antwort der Oberfläche zu ihrer Anfrage findet. */
let nextId = 1;

/** Fortschritt höchstens alle 100 ms senden (die Prüfsumme meldet jedes gelesene MB), Anfang und Ende immer. */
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
 * Anfragen an die Oberfläche (Einblendungen, Standbilder), die noch auf Antwort warten. Jede endet spätestens
 * mit Abbruch, Zeitlimit oder wenn die Oberfläche neu lädt oder abstürzt (Issue #137); sonst hinge die Ausgabe
 * und sperrte jede weitere bis zum Neustart.
 */
const pending = new Map<number, { resolve: (v: unknown) => void; reject: (e: unknown) => void }>();
/** So lange darf die Oberfläche für ein Häppchen Einblendungen oder ein Standbild brauchen. */
const BRIDGE_TIMEOUT_MS = 120_000;
const RENDERER_EVENTS = ["render-process-gone", "did-start-loading", "destroyed"] as const;

/**
 * Eine Anfrage an die Oberfläche schicken (`send` bekommt die Nummer) und auf ihre Antwort warten. Die Antwort trifft
 * in `registerOverlayBridge` ein; die Gegenseite ist `onOverlayRequest`/`onStillRequest` in
 * `apps/desktop/src/preload/preload.ts`. `what` benennt das Erwartete für die Fehlermeldung.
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
      () =>
        fail(
          bug(
            "main/export",
            `Die Oberfläche hat ${what} nicht innerhalb von ${BRIDGE_TIMEOUT_MS / 60_000} Minuten geliefert`,
          ),
        ),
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

/** Lässt die Oberfläche einen Bildausschnitt als JPEG zeichnen (PDF-Seiten kann ffmpeg nicht lesen). */
function stillVia(wc: WebContents, signal: AbortSignal) {
  return (src: { id: string; fileName: string }, ref: ImageRef) =>
    askRenderer<Buffer | null>(wc, signal, "ein Standbild", (id) =>
      wc.send(IPC.stillRequest, id, ref, /\.pdf$/i.test(src.fileName)),
    );
}

/** Antworten der Oberfläche auf `askRenderer` annehmen; einmal beim Start angemeldet (`ipc/export.ts`). */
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

/** Lässt die Oberfläche die Einblendungen zeichnen, in Häppchen, damit die IPC-Nachrichten klein bleiben. */
function overlayVia(wc: WebContents, signal: AbortSignal): OverlayRenderer {
  const ask = (tl: OverlayHeader, frames: OverlayFrame[], format: MontageFormat) =>
    askRenderer<Buffer[]>(wc, signal, "die Einblendungen", (id) => wc.send(IPC.overlayRequest, id, tl, frames, format));
  return async (tl, frames, format) => {
    const out: Buffer[] = [];
    for (let i = 0; i < frames.length; i += CHUNK) out.push(...(await ask(tl, frames.slice(i, i + CHUNK), format)));
    return out;
  };
}

/** Das Format, das eine Ausgabe mit diesen Einstellungen rechnet. */
const formatOf = (settings: ExportSettings): MontageFormat =>
  montageFormat({ height: settings.videoHeight, fps: settings.videoFps });

/**
 * Echtzeit ist der Standard. Nach Episoden geschnitten wird nur, wenn der Einsatz Episoden bildet
 * und ausdrücklich realtime === false verlangt ist.
 */
function modeOf(s: ProjectStore, sessionId: string, realtime?: boolean) {
  const episodes = s.getSession(sessionId).episodes;
  return { mode: episodes && realtime === false ? ("episodes" as const) : ("realtime" as const), episodes };
}

/**
 * Die Montage zum Ansehen im Schritt „Vorschau“ (Issue #131, `Watch.tsx` in der Oberfläche): die Seite des Viewers in
 * der Fassung für die App und der Ablauf zum Abspielen aus den Originalen. Gerechnet wird kein Video, gelesen keine
 * Datei; die Wellenformen kommen aus der Tonspur-Analyse, soweit sie schon vorliegt.
 */
export function watchPreview(s: ProjectStore, sessionId: string, realtime?: boolean): WatchPreview {
  const transcript = buildSessionTranscript(s, sessionId, modeOf(s, sessionId, realtime));
  const format = projectFormat(s);
  // Gerätespuren wie im Montagevideo mit „Tonspur je Gerät“: erst ab zwei Geräten mit Ton.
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
 * Ordner der Ausgabe im gewählten Ordner `parent`: `<base>`, außer ein anderer Einsatz dieses Projekts hat schon dorthin
 * ausgegeben (gleiches Datum und gleicher Titel, oder Titel, die sich nur in Zeichen unterscheiden, die nicht in
 * Dateinamen dürfen). Dann `<base> (2)`, `<base> (3)` …: der erste Ordner, den kein anderer Einsatz belegt (#230). Groß-
 * und Kleinschreibung zählen nicht, weil macOS und Windows sie im Dateinamen meist nicht unterscheiden. Hat dieser
 * Einsatz schon in einen dieser Ordner ausgegeben, bleibt er dort, auch wenn inzwischen ein niedrigerer frei ist.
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
 * Vorschau im Schritt „Ausgeben“: das Einsatztranskript, wie es im .docx stehen wird, dazu Dauer, Episoden und die
 * geschätzte Größe des Montagevideos (`montage-size.ts`). Liest nur.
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
      clock: e.clock,
      head: e.head,
      body: e.body,
    })),
    context: transcript.context.map((c) => ({ key: c.key, head: c.head, details: c.details, body: c.body })),
  };
}

/** Einstellungen so, wie sie das Ergebnis bestimmen (Episodenschnitt nur, wenn der Einsatz Episoden bildet). */
export function exportSettings(s: ProjectStore, sessionId: string, opts: ExportChoices): ExportSettings {
  // Ohne Angabe gilt das Format, das für das Projekt gewählt ist.
  const format = montageFormat({
    height: opts.videoHeight ?? projectFormat(s).height,
    fps: opts.videoFps ?? projectFormat(s).fps,
  });
  return {
    video: opts.video,
    resolve: opts.resolve === true,
    mixAudio: opts.mixAudio !== false,
    realtime: modeOf(s, sessionId, opts.realtime).mode === "realtime",
    // Ohne Video gibt es keine Tonspuren: dann zählt die Einstellung nicht.
    deviceTracks: opts.video && opts.deviceTracks !== false,
    // Der Viewer gehört zum Video.
    viewer: opts.video && opts.viewer !== false,
    readme: opts.readme !== false,
    changeLog: opts.changeLog !== false,
    manifest: opts.manifest !== false,
    // Auf Wunsch (Issue #206): Ohne ausdrückliche Wahl kommen keine Metadaten in den Ordner.
    roCrate: opts.roCrate === true,
    // Standard aus (Issue #208): Die Originale eines Feldtags sind schnell 40 GB.
    originals: opts.originals === true,
    videoHeight: format.height,
    videoFps: format.fps,
  };
}

/** Letzte Ausgabe des Einsatzes im Vergleich zum jetzigen Stand; null, wenn er noch nie ausgegeben wurde. */
export function exportStatus(s: ProjectStore, sessionId: string, opts: ExportChoices): ExportStatus | null {
  const record = s.getExportRecord(sessionId);
  return record ? compareExport(s, record, exportSettings(s, sessionId, opts)) : null;
}

/**
 * Übersicht des Projekts (Issue #203): je Einsatz die Kennwerte und sein Stand. Die Zahlen beschreiben den Stand im
 * Projekt. Verglichen wird mit der letzten Ausgabe in ihren eigenen Einstellungen: „stale“ heißt, im Einsatz hat sich
 * seitdem etwas geändert. Ein Einsatz ohne Ausgabe wird so beschrieben, wie er mit Montagevideo ausgegeben würde.
 */
export function projectOverview(s: ProjectStore): OverviewSession[] {
  return s.listSessions().map((x) => {
    const settings = s.getExportRecord(x.id)?.options ?? exportSettings(s, x.id, { video: true });
    return { ...methodsSummary(s, x.id, settings), place: x.place ?? "" };
  });
}

/**
 * Zahlen für die Beleg-Karte nach der Ausgabe (Issue #192), mit denselben Einstellungen wie die Ausgabe: Zeitspanne
 * der Montage, Quellen und Geräte, Zeilen des Einsatztranskripts und die Montage-ID.
 */
export function exportCard(s: ProjectStore, sessionId: string, opts: Parameters<typeof exportSettings>[2]): ExportCard {
  const settings = exportSettings(s, sessionId, opts);
  const session = s.getSession(sessionId);
  const transcript = buildSessionTranscript(s, sessionId, {
    mode: session.episodes && !settings.realtime ? "episodes" : "realtime",
    episodes: session.episodes,
  });
  const { input } = transcript;
  // Ohne Nachlauf: „bis“ ist das Ende des Einsatzes, nicht des Videos.
  const segments = sessionSegments(transcript.plan);
  const hm = (ms: number) => formatClock(ms).slice(0, 5);
  return {
    title: session.title,
    date: session.date,
    place: session.place,
    from: segments.length ? hm(segments[0]!.fromMs) : null,
    to: segments.length ? hm(segments.at(-1)!.toMs) : null,
    sources: input.sources.length,
    // Tagebuchseiten hängen nicht an einem Gerät, auch wenn ein Scanner eingetragen ist.
    devices: new Set(input.sources.filter((x) => x.kind !== "diary" && x.deviceId).map((x) => x.deviceId)).size,
    lines: transcript.entries.length,
    montageId: transcript.header.montageId,
  };
}

/**
 * Während der Ausgabe wach bleiben (Issue #142): Der Rechner geht nicht in den Ruhezustand, der Bildschirm darf
 * aber aus. Die Oberfläche zeichnet die Einblendungen und wird sonst gedrosselt, wenn ihr Fenster verdeckt ist oder
 * der Bildschirm aus ist; auch das wird für die Dauer der Ausgabe abgeschaltet. Gibt das Aufräumen zurück.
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

/** Ordner der Montage-Zwischenspeicher, je Einsatz ein Unterordner. */
export function montageCacheRoot(): string {
  return join(app.getPath("userData"), "Montage-Zwischenspeicher");
}

/** Laufende Ausgabe abbrechen, welche es auch ist: beim Schließen der App. */
export function abortExport(): void {
  if (batch) batch.aborted = true;
  controller?.abort();
}

/** Fortschritt melden, solange das Fenster noch da ist (beim Schließen läuft die Ausgabe noch kurz weiter). */
function safeSend(wc: WebContents, channel: string, ...args: unknown[]): void {
  if (!wc.isDestroyed()) wc.send(channel, ...args);
}

/** Laufende Ausgabe dieses Einsatzes abbrechen (sonst nichts). */
export function cancelExport(sessionId: string): void {
  if (running !== sessionId) return;
  // Wer mitten in „Alle Einsätze ausgeben…“ abbricht, meint das Ganze.
  if (batch) batch.aborted = true;
  controller?.abort();
}

/**
 * Eine Ausgabe von Anfang bis Ende, in den Ordner `parent` (schon gewählt, siehe `ipc/export.ts`): Originale prüfen,
 * fehlende Sprachpegel messen, Stand festhalten, schreiben lassen, Ausgabe vermerken. Das Ergebnis sagt der Oberfläche,
 * ob geschrieben, abgebrochen oder wegen der Prüfung angehalten wurde (`ExportRunResult`).
 */
export async function runExport(
  s: ProjectStore,
  wc: WebContents,
  sessionId: string,
  parent: string,
  opts: ExportChoices & {
    /** Zeile zur Software (Version, DOI) für die LIESMICH. */
    software?: string;
    /** Feldspur mit Version und Adresse für die Metadaten (RO-Crate). */
    softwareRef?: { version: string; url: string };
    /** Auffälligkeiten der Prüfung bewusst übergehen (fehlende Pflichtdateien halten die Ausgabe trotzdem an). */
    acceptOriginals?: boolean;
    /** Kopie der Projektdatei zu den Originalen (Standard ja); der Projektordner legt sie einmal für alle ab. */
    projectFile?: boolean;
  },
): Promise<ExportRunResult> {
  // Eine Ausgabe nach der anderen: ffmpeg und die Einblendungen brauchen die ganze Maschine.
  if (running) throw E.exportRunning();
  running = sessionId;
  const ctrl = new AbortController();
  controller = ctrl;
  const sleepAgain = keepAwake(wc);
  try {
    // Erster Schritt der Ausgabe, erst nach der Ordnerwahl (Issue #116): Originale mit Prüfsumme prüfen. Das dauert
    // bei großen Einsätzen Minuten, schon geprüfte Dateien merkt sich die App. Findet die Prüfung etwas, entscheidet
    // die Person; der gewählte Ordner kommt mit zurück, damit „Trotzdem ausgeben“ nicht noch einmal fragt.
    // Jede Meldung geht über sendState, damit die Oberfläche immer den aktuellen Schritt samt Dateiliste sieht.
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
    // Fehlende Sprachpegel zuerst messen: Sie gehören zum Stand der Ausgabe (Lautstärke im Video, Begleitprotokoll).
    // Gemessen erst während der Ausgabe, stünde eine frische Ausgabe sofort als „Veraltet“ da.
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
    // Stand beim Start: Was sich während der Ausgabe ändert, kommt in die nächste (und macht diese veraltet).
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
    // Sobald in denselben Ordner geschrieben wird, gilt der alte Stand nicht mehr: Schlägt die Ausgabe fehl, bricht
    // sie ab oder stürzt die App ab, lägen dort sonst halbe Dateien unter dem Vermerk „aktuell“. Scheitert schon die
    // Vorabprüfung, ist noch nichts geschrieben: Stand behalten.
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
      // Stand beim Start, wie der Fingerabdruck.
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
      // Jede Meldung trägt die Dateiliste und die Stelle der Montage mit (Issue #199), damit die Oberfläche den
      // ganzen Stand aus der letzten Meldung lesen kann.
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
    // Nicht rückgängig zu machen und kein Forschungsdatum: steht außerhalb des Verlaufs in der Projektdatei.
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
