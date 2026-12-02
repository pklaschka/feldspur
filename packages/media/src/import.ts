/**
 * Einsammeln: Dateien und Ordner durchgehen, Art erkennen, Metadaten und
 * Prüfsumme lesen, Zeitbelege und eine Gerätevermutung bilden. Ergebnis ist
 * ein Importplan, den die Oberfläche anzeigt, bevor er ins Projekt übernommen wird.
 *
 * Einordnung: erster Schritt der App. `apps/desktop/src/main/ipc/sessions.ts` ruft `scanPaths` (nur lesen) und
 * danach `applyImport` (schreibt Geräte, Quellen (`sources`) und Zeitbelege (`TimeEvidence`) in die Projektdatei).
 * Der untere Teil der Datei gehört zu „Zeitbelege neu lesen“ im Gerätemenü
 * (`apps/desktop/src/main/ipc/sync.ts`, IPC `rereadDevice`): `rereadSource`, `rereadChanges`, `applyReread`.
 * Bausteine: `classify.ts` (Art), `probe.ts` (Metadaten), `evidence.ts` und `clip-times.ts` (Zeitbelege), `hash.ts`
 * (Prüfsumme), alle in `packages/media/src/`.
 */
import { readdir, stat } from "node:fs/promises";
import { basename, join, resolve } from "node:path";
import { utcToLocal, type Device, type Id, type ProjectStore, type Source, type SourceKind } from "@feldspur/core";
import { classify, filenameFamily, isIgnored } from "./classify.ts";
import {
  evidenceAppliesTo,
  evidenceFromExif,
  evidenceFromFilename,
  evidenceFromMediaTags,
  type EvidenceDraft,
} from "./evidence.ts";
import { refineClipTimes } from "./clip-times.ts";
import { sha256File } from "./hash.ts";
import { log, logSince, logSize } from "./log.ts";
import { probeMedia, readImageExif, type ImageExif, type MediaProbe } from "./probe.ts";
import { defineErrors, type ErrorsOf, FeldspurError, outside } from "@feldspur/core/errors";

const E = defineErrors("media/import", {
  fileUnreadable: outside<{ fileName: string }>(),
  folderUnreadable: outside<{ folderName: string }>(),
});
/** Fehler aus diesem Modul; die Texte dazu stehen in `apps/desktop/src/renderer/errors/texts/`. */
export type ImportErrors = ErrorsOf<typeof E>;

/** Eine gelesene Datei im Importplan: alles, was `applyImport` braucht, um daraus eine Quelle (`Source`) zu machen. */
export interface ImportCandidate {
  path: string;
  fileName: string;
  sizeBytes: number;
  sha256: string;
  kind: SourceKind;
  /** Länge in ms; null bei allem außer Ton und Video oder wenn sie nicht lesbar war. */
  durationMs: number | null;
  /** Rohe Metadaten: `media` (ffprobe, `MediaProbe`) und/oder `exif` (`ImageExif`). */
  metadata: Record<string, unknown>;
  /** Gerätevermutung: gleiche Schlüssel = gleiches Gerät. */
  deviceKey: string;
  deviceLabel: string;
  /** Zeitbelege aus Metadaten und Dateiname; leer bei Tagebuch und Notizen. */
  evidence: EvidenceDraft[];
  /** Hinweise für die Oberfläche („Keine Zeitangabe gefunden“). */
  warnings: string[];
}

/** Stand beim Einsammeln, für Fortschrittsbalken und Restzeit. */
export interface ScanProgress {
  /** Erst Dateien suchen (Anzahl wächst), dann jede lesen und prüfen. */
  phase: "listing" | "reading";
  /** Fertig gelesene Dateien. */
  done: number;
  /** Beim Suchen: bisher gefunden. Beim Lesen: alle. */
  total: number;
  /** Gelesene Bytes aller Dateien (Prüfsummen dominieren die Dauer). */
  bytesDone: number;
  bytesTotal: number;
  /** Datei, die gerade gelesen wird (leer, wenn fertig). */
  path: string;
  /** Davon aus einem früheren, abgebrochenen Versuch übernommen, ohne neu zu lesen. */
  reused: number;
  /** Bytes dieser übernommenen Dateien (zählen für die Restzeit nicht als gelesen). */
  bytesReused: number;
  /** Was bisher gelesen wurde, je Quellenart, mit Geräten und Zeitspanne (Issue #197); beim Suchen leer. */
  found: ScanTally;
}

/**
 * Zusammenfassung gelesener Dateien (Issue #197): Anzahl je Quellenart, vermutete Geräte und die Zeitspanne der
 * Aufnahmen „laut Gerätezeit“, also vor jedem Abgleich der Uhren. Alles stammt aus dem, was das Einsammeln ohnehin
 * liest; nichts wird dafür zusätzlich gelesen.
 */
export interface ScanTally {
  kinds: Partial<Record<SourceKind, number>>;
  /** Verschiedene Gerätevermutungen (`deviceKey`). */
  devices: number;
  /** Frühester Beginn und spätestes Ende als Ortszeit (`LocalMs`); null, solange keine Datei eine Zeit trägt. */
  fromMs: number | null;
  toMs: number | null;
  /** Summe der Längen aller Ton- und Videoaufnahmen in ms (0, wenn keine Länge lesbar war). */
  durationMs: number;
}

/**
 * Zeitspanne einer gelesenen Datei laut Gerätezeit: erster Zeitbeleg; als UTC markierte Angaben in `timeZone`, außer
 * das Gerät schreibt erkennbar Ortszeit hinein (`local`, wie `applyImport` es für neue Geräte entscheidet).
 */
function deviceSpan(c: ImportCandidate, timeZone: string | undefined, local: boolean) {
  const e = c.evidence[0];
  if (!e) return null;
  const at = e.utcMs !== null && timeZone && !local ? utcToLocal(e.utcMs, timeZone) : e.localMs;
  const from = at - e.atMediaMs;
  return { from, to: from + (c.durationMs ?? 0) };
}

/** Arten mit eigenem Gerät; Tagebuch und Notizen landen bei Sammelgeräten und zählen nicht als „erkanntes Gerät“. */
const DEVICE_KINDS = new Set<SourceKind>(["video", "audio", "photo", "gps"]);

/**
 * Zusammenfassung über gelesene Dateien, für den Fortschritt beim Einsammeln. Clipzeiten werden vorher wie beim
 * Übernehmen nachgeschärft (`refineClipTimes`: Stempel am Aufnahmeende, Kamera-Timecode). Eine Annäherung bleibt es
 * trotzdem: Bestehende Geräte mit eigener Einstellung („Zeitstempel sind UTC“) kennt das Lesen nicht.
 */
export function tallyCandidates(candidates: readonly ImportCandidate[], timeZone?: string): ScanTally {
  const refined = refineClipTimes([...candidates]);
  const groups = new Map<string, ImportCandidate[]>();
  for (const c of refined) {
    const own = groups.get(c.deviceKey);
    if (own) own.push(c);
    else groups.set(c.deviceKey, [c]);
  }
  const local = new Set(
    timeZone ? [...groups].filter(([, own]) => stampsLookLocal(own, timeZone)).map(([key]) => key) : [],
  );
  const kinds: Partial<Record<SourceKind, number>> = {};
  const devices = new Set<string>();
  let fromMs: number | null = null;
  let toMs: number | null = null;
  let durationMs = 0;
  for (const c of refined) {
    kinds[c.kind] = (kinds[c.kind] ?? 0) + 1;
    if (DEVICE_KINDS.has(c.kind)) devices.add(c.deviceKey);
    durationMs += c.durationMs ?? 0;
    const span = deviceSpan(c, timeZone, local.has(c.deviceKey));
    if (span) {
      fromMs = fromMs === null ? span.from : Math.min(fromMs, span.from);
      toMs = toMs === null ? span.to : Math.max(toMs, span.to);
    }
  }
  return { kinds, devices: devices.size, fromMs, toMs, durationMs };
}

const EMPTY_TALLY: ScanTally = { kinds: {}, devices: 0, fromMs: null, toMs: null, durationMs: 0 };

export interface ScanOptions {
  onProgress?: (p: ScanProgress) => void;
  /** Zeitzone des Einsatzes: als UTC markierte Zeitangaben zählen für `found` in dieser Ortszeit. */
  timeZone?: string;
  /** Abbrechen: scanPaths wirft dann einen AbortError und gibt nichts zurück. */
  signal?: AbortSignal;
  /** Schon vollständig gelesene Dateien; ein zweiter Versuch übernimmt sie, solange sie unverändert sind. */
  cache?: ScanCache;
  /**
   * Eine Datei oder ein Ordner ließ sich nicht lesen. Ohne diesen Rückruf bricht das ganze Einsammeln ab; mit ihm
   * wird die Datei übersprungen und als Fehler gemeldet (`media/import.fileUnreadable` oder `.folderUnreadable`, mit
   * dem Fehler des Systems als Ursache). Wer alle sammelt, meldet sie am Ende als einen Sammelfehler.
   */
  onSkipped?: (path: string, error: FeldspurError) => void;
}

/** Gefundene Datei vor dem Lesen; Größe und Änderungszeit dienen als Schlüssel im `ScanCache`. */
interface Listed {
  path: string;
  size: number;
  mtimeMs: number;
}

const stampKey = (f: Listed) => `${f.path}|${f.size}|${f.mtimeMs}`;

/**
 * Ergebnisse vollständig gelesener Dateien, je Pfad, Größe und Änderungszeit. Ändert sich die Datei, passt der
 * Schlüssel nicht mehr und sie wird neu gelesen. Liegt im Speicher, nicht im Projekt.
 */
export class ScanCache {
  private readonly known = new Map<string, ImportCandidate>();
  get(f: Listed): ImportCandidate | undefined {
    return this.known.get(stampKey(f));
  }
  set(f: Listed, c: ImportCandidate): void {
    this.known.set(stampKey(f), c);
  }
  get size(): number {
    return this.known.size;
  }
}

/** Erste Zeile dessen, was ein Fehler der Entwicklung sagt: bei ffmpeg der Anfang der Fehlerausgabe. */
const errorLine = (e: unknown) => {
  const text = e instanceof FeldspurError ? (e.detail ?? e.message) : e instanceof Error ? e.message : String(e);
  return text.split("\n")[0] ?? text;
};

/** Kurzer deutscher Grund fürs Protokoll, warum eine Datei oder ein Ordner nicht lesbar war. */
const errText = (e: unknown) => {
  const code = (e as NodeJS.ErrnoException).code;
  if (code === "ENOENT") return "nicht gefunden";
  if (code === "EACCES" || code === "EPERM") return "keine Leserechte";
  return errorLine(e);
};

/** Datei oder Ordner (mit allen Unterordnern) in `out` sammeln; `found` meldet jeden Fund für den Fortschritt. */
async function walk(path: string, out: Listed[], opts: ScanOptions, found: () => void): Promise<void> {
  opts.signal?.throwIfAborted();
  let st;
  try {
    st = await stat(path);
  } catch (e) {
    if (!opts.onSkipped) throw e;
    log("einsammeln", `übersprungen ${path}: ${errText(e)}`);
    opts.onSkipped(path, E.fileUnreadable({ fileName: basename(path) }, { cause: e }));
    return;
  }
  if (st.isDirectory()) {
    let entries: string[];
    try {
      entries = (await readdir(path)).sort((a, b) => a.localeCompare(b));
    } catch (e) {
      if (!opts.onSkipped) throw e;
      log("einsammeln", `Ordner übersprungen ${path}: ${errText(e)}`);
      opts.onSkipped(path, E.folderUnreadable({ folderName: basename(path) }, { cause: e }));
      return;
    }
    log("einsammeln", `durchsucht Ordner ${path} (${entries.length} Einträge)`);
    for (const e of entries) {
      if (isIgnored(e)) log("einsammeln", `ignoriert ${join(path, e)} (System- oder Begleitdatei)`);
      else await walk(join(path, e), out, opts, found);
    }
  } else if (st.isFile() && !isIgnored(basename(path))) {
    out.push({ path: resolve(path), size: st.size, mtimeMs: st.mtimeMs });
    found();
  }
}

/** Alle Dateien unter `paths`, jede nur einmal, auch wenn Pfade sich überschneiden. */
async function listWithStats(paths: string[], opts: ScanOptions = {}): Promise<Listed[]> {
  const out: Listed[] = [];
  let last = 0;
  const found = () => {
    const now = Date.now();
    if (now - last < 150) return;
    last = now;
    opts.onProgress?.({
      phase: "listing",
      done: 0,
      total: out.length,
      bytesDone: 0,
      bytesTotal: 0,
      path: out.at(-1)?.path ?? "",
      reused: 0,
      bytesReused: 0,
      found: EMPTY_TALLY,
    });
  };
  for (const p of paths) await walk(p, out, opts, found);
  const seen = new Set<string>();
  return out.filter((f) => !seen.has(f.path) && !!seen.add(f.path));
}

/** Nur die Pfade aller Dateien, die das Einsammeln lesen würde. */
export async function listFiles(paths: string[]): Promise<string[]> {
  return (await listWithStats(paths)).map((f) => f.path);
}

/** Name eines vermuteten Geräts, wenn die Metadaten kein Modell nennen. */
const KIND_DEVICE: Partial<Record<SourceKind, string>> = {
  video: "Kamera",
  audio: "Audiorekorder",
  photo: "Fotos",
  gps: "GPS",
  note: "Notizen",
};

/** Buchstaben am Anfang der Dateinamen-Familie: "C####.mp4" → "C", "IMG_########_######.jpg" → "IMG". */
function familyPrefix(family: string): string {
  return (
    family
      .replace(/[#].*$/, "")
      .replace(/\.[a-z0-9]{2,4}$/i, "")
      // Endzeichen nicht mit „[…]+$“ abschneiden: das prüft lange Folgen davon quadratisch.
      .replace(/[^_\-\s.][_\-\s.]*$/, (m) => m[0]!)
      .replace(/^[_\-\s.]+$/, "")
  );
}

/** Gerätevermutung wie beim Einsammeln: Modell aus den Metadaten, sonst Dateinamen-Familie; Tagebuch eigenes Gerät. */
export function deviceGuess(
  fileName: string,
  kind: SourceKind,
  exif: ImageExif | null,
  probe: MediaProbe | null,
): { key: string; label: string } {
  if (kind === "diary") return { key: "diary", label: "Tagebuch" };
  const make = exif?.make ?? probe?.tags["com.apple.quicktime.make"] ?? probe?.tags["make"];
  const model = exif?.model ?? probe?.tags["com.apple.quicktime.model"] ?? probe?.tags["model"];
  if (model) {
    const label = make && !model.toLowerCase().startsWith(make.toLowerCase()) ? `${make} ${model}` : model;
    return { key: `model:${label.toLowerCase()}`, label };
  }
  const family = filenameFamily(fileName);
  const prefix = familyPrefix(family);
  const base = KIND_DEVICE[kind] ?? "Gerät";
  return { key: `family:${family.toLowerCase()}`, label: prefix ? `${base} ${prefix}` : base };
}

/** Zeitbelege einer Datei aus Metadaten, EXIF und Dateinamen (vor dem Abgleich über alle Clips eines Geräts). */
function timeEvidenceOf(fileName: string, probe: MediaProbe | null, exif: ImageExif | null): EvidenceDraft[] {
  return [...(probe ? evidenceFromMediaTags(probe) : []), ...evidenceFromExif(exif), ...evidenceFromFilename(fileName)];
}

/** Eine Datei lesen: Art, Metadaten, Zeitbelege, Gerätevermutung und Prüfsumme (die ganze Datei wird gelesen). */
export async function inspectFile(
  path: string,
  opts: { signal?: AbortSignal; onBytes?: (bytes: number) => void } = {},
): Promise<ImportCandidate> {
  const fileName = basename(path);
  const st = await stat(path);
  const warnings: string[] = [];
  let kind = classify(fileName);
  let probe: MediaProbe | null = null;
  let exif: ImageExif | null = null;

  if (kind === "video" || kind === "audio") {
    try {
      probe = await probeMedia(path, { signal: opts.signal });
      // Videoendung, aber nur eine Tonspur: als Tonaufnahme führen.
      if (kind === "video" && !probe.hasVideo && probe.hasAudio) kind = "audio";
      if (probe.durationMs === null) warnings.push("Länge nicht lesbar");
    } catch (e) {
      opts.signal?.throwIfAborted();
      warnings.push(`ffprobe: ${errorLine(e)}`);
    }
  } else if (kind === "photo" || kind === "diary") {
    exif = await readImageExif(path);
    // Zweite Einschätzung, jetzt mit EXIF: Ein Bild mit Kameradaten ist ein Foto, auch wenn der Name nach Scan klingt.
    kind = classify(fileName, { hasCameraExif: !!(exif?.model || exif?.dateTimeOriginal) });
  }

  const evidence = evidenceAppliesTo(kind) ? timeEvidenceOf(fileName, probe, exif) : [];
  if (evidenceAppliesTo(kind) && evidence.length === 0) warnings.push("Keine Zeitangabe gefunden");

  const device = deviceGuess(fileName, kind, exif, probe);
  const metadata: Record<string, unknown> = {};
  if (probe) metadata.media = probe;
  if (exif) metadata.exif = exif;

  return {
    path,
    fileName,
    sizeBytes: st.size,
    sha256: await sha256File(path, opts),
    kind,
    durationMs: kind === "video" || kind === "audio" ? (probe?.durationMs ?? null) : null,
    metadata,
    deviceKey: device.key,
    deviceLabel: device.label,
    evidence,
    warnings,
  };
}

/** Eine Zeile fürs Protokoll: was beim Lesen einer Datei herauskam. */
function describeCandidate(c: ImportCandidate): string {
  const times = c.evidence.map((e) => `${e.kind} ${e.detail}`.trim()).join("; ") || "keine Zeitangabe";
  const warn = c.warnings.length ? `, Hinweise: ${c.warnings.join("; ")}` : "";
  return `${c.kind}, Gerät „${c.deviceLabel}“, SHA-256 ${c.sha256.slice(0, 12)}…, Zeit: ${times}${warn}`;
}

/**
 * Dateien und Ordner einsammeln. Liest nur, verändert nichts: Ein Abbruch (signal) hinterlässt nichts, und erst
 * applyImport schreibt ins Projekt, in einem Rutsch.
 */
export async function scanPaths(paths: string[], opts: ScanOptions = {}): Promise<ImportCandidate[]> {
  const started = performance.now();
  const files = await listWithStats(paths, opts);
  const bytesTotal = files.reduce((n, f) => n + f.size, 0);
  log("einsammeln", `${files.length} Dateien gefunden (${logSize(bytesTotal)}) in ${paths.join(", ")}`);
  const out: ImportCandidate[] = [];
  let bytesDone = 0;
  let reused = 0;
  let bytesReused = 0;
  let last = 0;
  // Zusammenfassung nur neu bilden, wenn eine Datei dazukam (nicht bei jeder Byte-Meldung).
  let found = EMPTY_TALLY;
  let foundFor = 0;
  const report = (done: number, path: string, extra = 0, force = false) => {
    const now = Date.now();
    if (!force && now - last < 150) return;
    last = now;
    if (foundFor !== out.length) {
      found = tallyCandidates(out, opts.timeZone);
      foundFor = out.length;
    }
    opts.onProgress?.({
      phase: "reading",
      done,
      total: files.length,
      bytesDone: bytesDone + extra,
      bytesTotal,
      path,
      reused,
      bytesReused,
      found,
    });
  };
  for (const [i, f] of files.entries()) {
    opts.signal?.throwIfAborted();
    const known = opts.cache?.get(f);
    if (known) {
      log("einsammeln", `unverändert seit dem letzten Lesen, übernommen: ${f.path}`);
      out.push(known);
      reused++;
      bytesReused += f.size;
      bytesDone += f.size;
      report(i + 1, f.path);
      continue;
    }
    report(i, f.path, 0, true);
    const fileStarted = performance.now();
    log("einsammeln", `liest ${f.path} (${logSize(f.size)})`);
    try {
      const c = await inspectFile(f.path, { signal: opts.signal, onBytes: (b) => report(i, f.path, b) });
      opts.cache?.set(f, c);
      out.push(c);
      log("einsammeln", `  ${describeCandidate(c)}, ${logSince(fileStarted)}`);
    } catch (e) {
      opts.signal?.throwIfAborted();
      if (!opts.onSkipped) throw e;
      log("einsammeln", `übersprungen ${f.path}: ${errText(e)}`);
      opts.onSkipped(f.path, E.fileUnreadable({ fileName: basename(f.path) }, { cause: e }));
    }
    bytesDone += f.size;
  }
  report(files.length, "", 0, true);
  log("einsammeln", `${out.length} Dateien gelesen (${reused} unverändert übernommen) in ${logSince(started)}`);
  return out;
}

export interface ApplyImportOptions {
  /** Person, der neu angelegte Geräte zugeordnet werden. */
  personId?: Id | null;
}

export interface ApplyImportResult {
  sources: Source[];
  devicesCreated: Device[];
  /** Schon im Einsatz vorhandene Dateien (gleiche Prüfsumme). */
  duplicates: { candidate: ImportCandidate; existing: Source }[];
  /**
   * Schon eingesammelte Quellen, deren gelesene Zeitbelege mit den neuen Clips desselben Geräts nachgeschärft wurden
   * (Aufnahmeende, Kamera-Timecode; Issue #150).
   */
  refreshed: number;
}

/**
 * Schreibt ein Gerät Ortszeit in als UTC markierte Felder? Prüfbar, wenn der Dateiname auch eine
 * Uhrzeit trägt: Liegt der Stempel wie geschrieben nahe am Dateinamen, umgerechnet aber nicht,
 * ist es Ortszeit. Die Mehrheit der Dateien eines Geräts entscheidet; ohne Hinweis gilt UTC.
 */
export function stampsLookLocal(candidates: ImportCandidate[], timeZone: string): boolean {
  const NEAR = 5 * 60_000;
  let local = 0;
  let utc = 0;
  for (const c of candidates) {
    const named = c.evidence.find((e) => e.kind === "filename");
    // Ein Name in UTC (Pixel) taugt nicht als Ortszeit-Vergleich.
    if (!named || (named.utcMs !== null && named.utcMs !== undefined)) continue;
    for (const e of c.evidence) {
      if (e.kind !== "metadata" || e.utcMs === null || e.utcMs === undefined) continue;
      // Verglichen wird der Beginn: ein Stempel am Aufnahmeende (siehe clip-times.ts) um die Länge zurückgerechnet.
      const atMs = e.atMediaMs ?? 0;
      const asWritten = Math.abs(e.localMs - atMs - named.localMs);
      const converted = Math.abs(utcToLocal(e.utcMs, timeZone) - atMs - named.localMs);
      if (Math.abs(asWritten - converted) < NEAR) continue; // Zeitzone UTC oder kein Unterschied
      if (asWritten <= NEAR && asWritten < converted) local++;
      else if (converted <= NEAR) utc++;
    }
  }
  return local > utc;
}

/**
 * Nennt das Aufnahme-XML einer Kamera eine andere Zeitzone als die des Einsatzes (etwa +01:00 im Sommer in
 * Deutschland), ist meist nur die Zone falsch eingestellt, die Uhr aber nach der Ortszeit gestellt. Dann gilt die
 * Uhrzeit wie geschrieben; die Zone steht im Zeitbeleg, und im Gerätemenü lässt sich auf UTC umstellen.
 */
export function cameraZoneDiffers(candidates: ImportCandidate[], timeZone: string): boolean {
  return candidates.some((c) =>
    c.evidence.some(
      (e) =>
        e.kind === "metadata" &&
        e.detail.includes("Kamera-XML") &&
        e.utcMs != null &&
        e.localMs - e.utcMs !== utcToLocal(e.utcMs, timeZone) - e.utcMs,
    ),
  );
}

/** Importplan in den Einsatz übernehmen: Geräte zuordnen oder anlegen, Quellen und Belege speichern. */
export function applyImport(
  store: ProjectStore,
  sessionId: Id,
  candidates: ImportCandidate[],
  opts: ApplyImportOptions = {},
): ApplyImportResult {
  return store.transaction(() => {
    const devices = new Map(store.listDevices(sessionId).map((d) => [d.matchKey, d]));
    const result: ApplyImportResult = { sources: [], devicesCreated: [], duplicates: [], refreshed: 0 };
    const seen = new Map<string, Source>();
    // Zeitbelege je Gerät nachschärfen (Aufnahmeende statt -beginn, Kamera-Timecode), zusammen mit den schon
    // eingesammelten Clips desselben Geräts: Wer nach und nach einsammelt, bekommt dieselben Lagen wie auf einmal.
    const earlier = earlierClips(store, sessionId, candidates, devices);
    const refinedAll = refineClipTimes([...candidates, ...earlier.map((e) => e.candidate)]);
    const refreshPlan = replacementPlan(
      store,
      sessionId,
      earlier.map((e) => e.read),
      refinedAll.slice(candidates.length).map((c) => c.evidence),
    );
    for (const p of refreshPlan) {
      for (const e of p.gone) store.deleteEvidence(e.id);
      for (const e of p.added) store.addEvidence({ ...e, sourceId: p.source.id });
    }
    result.refreshed = refreshPlan.filter((p) => p.gone.length || p.added.length).length;
    for (const p of refreshPlan)
      if (p.gone.length || p.added.length)
        log(
          "einsammeln",
          `schärft Zeitbelege von ${p.source.label} nach (${p.gone.length} ersetzt, ${p.added.length} neu)`,
        );
    // Chronologisch nach bestem Beleg, damit die Kurzzeichen der Reihenfolge im Feld folgen.
    const ordered = refinedAll
      .slice(0, candidates.length)
      .toSorted(
        (a, b) =>
          (a.evidence[0]?.localMs ?? Infinity) - (b.evidence[0]?.localMs ?? Infinity) ||
          a.fileName.localeCompare(b.fileName),
      );
    for (const c of ordered) {
      const existing = store.findSourceBySha(sessionId, c.sha256) ?? seen.get(c.sha256);
      if (existing) {
        log("einsammeln", `schon im Einsatz (gleiche Prüfsumme wie ${existing.fileName}): ${c.path}`);
        result.duplicates.push({ candidate: c, existing });
        continue;
      }
      let device = devices.get(c.deviceKey);
      if (!device) {
        device = store.addDevice({
          sessionId,
          label: c.deviceLabel,
          matchKey: c.deviceKey,
          personId: opts.personId ?? null,
        });
        devices.set(c.deviceKey, device);
        result.devicesCreated.push(device);
        log("einsammeln", `legt Gerät „${device.label}“ an`);
      }
      const src = store.addSource({
        sessionId,
        deviceId: device.id,
        kind: c.kind,
        title: c.fileName,
        originalPath: c.path,
        fileName: c.fileName,
        sizeBytes: c.sizeBytes,
        sha256: c.sha256,
        durationMs: c.durationMs,
        metadata: c.metadata,
      });
      for (const e of c.evidence) store.addEvidence({ ...e, sourceId: src.id });
      log(
        "einsammeln",
        `übernimmt ${src.label} ${c.path} (${c.evidence.length} ${c.evidence.length === 1 ? "Zeitbeleg" : "Zeitbelege"})`,
      );
      seen.set(c.sha256, src);
      result.sources.push(src);
    }
    const tz = store.getSession(sessionId).timeZone;
    // Nur für neu angelegte Geräte: Deuten die Dateien auf Ortszeit, „Zeitstempel sind UTC“ ausschalten.
    result.devicesCreated = result.devicesCreated.map((d) => {
      const own = ordered.filter((c) => c.deviceKey === d.matchKey);
      return stampsLookLocal(own, tz) || cameraZoneDiffers(own, tz)
        ? store.updateDevice(d.id, { timestampsAreUtc: false })
        : d;
    });
    return result;
  });
}

/** Neu gelesene Metadaten einer schon eingesammelten Quelle. */
export interface RereadSource {
  source: Source;
  metadata: Record<string, unknown>;
  evidence: EvidenceDraft[];
}

/**
 * Metadaten und Zeitbelege einer Quelle erneut aus der Originaldatei lesen, ohne Prüfsumme. Für Projekte, die mit
 * einer älteren Fassung eingesammelt wurden (neue Zeitquellen wie Kamera-Timecode).
 */
export async function rereadSource(source: Source, opts: { signal?: AbortSignal } = {}): Promise<RereadSource> {
  let probe: MediaProbe | null = null;
  let exif: ImageExif | null = null;
  if (source.kind === "video" || source.kind === "audio") probe = await probeMedia(source.originalPath, opts);
  else if (source.kind === "photo" || source.kind === "diary") exif = await readImageExif(source.originalPath);
  const metadata: Record<string, unknown> = { ...source.metadata };
  if (probe) metadata.media = probe;
  if (exif) metadata.exif = exif;
  const evidence = evidenceAppliesTo(source.kind) ? timeEvidenceOf(source.fileName, probe, exif) : [];
  return { source, metadata, evidence };
}

/** Belege, die aus der Datei gelesen sind und deshalb beim neuen Lesen ersetzt werden dürfen. */
const READ_KINDS = new Set(["metadata", "filename"]);
/** Zwei Belege mit gleichem Schlüssel gelten als derselbe (Vergleich alt gegen neu gelesen). */
const evidenceKey = (e: EvidenceDraft) =>
  [e.kind, e.clock, e.atMediaMs, e.localMs, e.utcMs ?? "", e.uncertaintyMs, e.detail, e.raw].join("|");

/**
 * Neu gelesene Zeitbelege übernehmen: je Gerät gemeinsam nachschärfen (wie beim Einsammeln), dann nur gelesene
 * Belege (Metadaten, Dateiname) ersetzen. Unveränderte Belege behalten ihre Kennung und ob sie eingeschaltet sind;
 * Anker, Ansagen, Handeingaben und Entscheidungen bleiben unberührt. Die Geräteeinstellungen (UTC, Zeitzone) auch.
 * Gibt zurück, bei wie vielen Quellen sich etwas geändert hat.
 */
export function applyReread(store: ProjectStore, sessionId: Id, read: RereadSource[]): number {
  const plan = rereadPlan(store, sessionId, read);
  return store.transaction(() => {
    for (const p of plan) {
      for (const e of p.gone) store.deleteEvidence(e.id);
      for (const e of p.added) store.addEvidence({ ...e, sourceId: p.source.id });
      if (p.metadataChanged) store.updateSource(p.source.id, { metadata: p.metadata });
    }
    return plan.filter((p) => p.gone.length || p.added.length).length;
  });
}

/** Ändert neues Lesen etwas (an Belegen oder Metadaten)? */
export function rereadChanges(store: ProjectStore, sessionId: Id, read: RereadSource[]): boolean {
  return rereadPlan(store, sessionId, read).some((p) => p.gone.length || p.added.length || p.metadataChanged);
}

/**
 * Schon eingesammelte Quelle in der Form eines Kandidaten, damit `refineClipTimes` sie mitrechnen kann. Als
 * Geräteschlüssel dient die Kennung des Geräts (ohne Gerät die der Quelle).
 */
const asCandidate = (r: RereadSource, deviceKey = r.source.deviceId ?? r.source.id): ImportCandidate => ({
  path: r.source.originalPath,
  fileName: r.source.fileName,
  sizeBytes: r.source.sizeBytes,
  sha256: r.source.sha256,
  kind: r.source.kind,
  durationMs: r.source.durationMs,
  metadata: r.metadata,
  deviceKey,
  deviceLabel: "",
  evidence: r.evidence,
  warnings: [],
});

/** Was „Zeitbelege neu lesen“ ändern würde, ohne es zu schreiben. */
function rereadPlan(store: ProjectStore, sessionId: Id, read: RereadSource[]) {
  const refined = refineClipTimes(read.map((r) => asCandidate(r)));
  return replacementPlan(
    store,
    sessionId,
    read,
    refined.map((c) => c.evidence),
  );
}

/**
 * Zeitbelege einer schon eingesammelten Quelle aus den gespeicherten Metadaten neu bilden, ohne die Datei zu öffnen.
 * Nur für Audio und Video mit gespeicherter Medienprobe; sonst `null`.
 */
function storedRead(source: Source): RereadSource | null {
  if (source.kind !== "audio" && source.kind !== "video") return null;
  const probe = source.metadata.media as MediaProbe | undefined;
  if (!probe) return null;
  return { source, metadata: source.metadata, evidence: timeEvidenceOf(source.fileName, probe, null) };
}

/**
 * Schon eingesammelte Clips der Geräte, zu denen neue Clips kommen, als Kandidaten (mit dem Geräteschlüssel der neuen).
 * Ein Gerät zählt nur, wenn seine gespeicherten Belege genau dem entsprechen, was die gespeicherten Metadaten heute
 * ergeben. Sonst stammen sie aus einer älteren Fassung oder wurden neu gelesen; das bleibt „Zeitbelege neu lesen“.
 */
function earlierClips(
  store: ProjectStore,
  sessionId: Id,
  candidates: ImportCandidate[],
  devices: Map<string, Device>,
): { read: RereadSource; candidate: ImportCandidate }[] {
  const keys = new Set(candidates.filter((c) => c.kind === "audio" || c.kind === "video").map((c) => c.deviceKey));
  const shas = new Set(candidates.map((c) => c.sha256));
  const sources = store.listSources(sessionId);
  const out: { read: RereadSource; candidate: ImportCandidate }[] = [];
  for (const key of keys) {
    const device = devices.get(key);
    if (!device) continue;
    const own = sources.filter((x) => x.deviceId === device.id && (x.kind === "audio" || x.kind === "video"));
    const read = own.flatMap((x) => storedRead(x) ?? []);
    if (!read.length || read.length !== own.length) continue;
    if (rereadPlan(store, sessionId, read).some((p) => p.gone.length || p.added.length)) continue;
    // Doppelt eingesammelte Dateien nicht zweimal zählen (sie würden sich selbst überlappen).
    for (const r of read) if (!shas.has(r.source.sha256)) out.push({ read: r, candidate: asCandidate(r, key) });
  }
  return out;
}

/** Was sich an gelesenen Belegen (Metadaten, Dateiname) ändert, wenn `fresh[i]` für `read[i]` gilt. */
function replacementPlan(store: ProjectStore, sessionId: Id, read: RereadSource[], freshAll: EvidenceDraft[][]) {
  const all = store.listEvidence(sessionId);
  return read.map((r, i) => {
    const fresh = freshAll[i]!;
    const old = all.filter((e) => e.sourceId === r.source.id && READ_KINDS.has(e.kind));
    const freshKeys = new Set(fresh.map(evidenceKey));
    const oldKeys = new Set(old.map(evidenceKey));
    return {
      source: r.source,
      metadata: r.metadata,
      gone: old.filter((e) => !freshKeys.has(evidenceKey(e))),
      added: fresh.filter((e) => !oldKeys.has(evidenceKey(e))),
      metadataChanged: JSON.stringify(r.metadata) !== JSON.stringify(r.source.metadata),
    };
  });
}
