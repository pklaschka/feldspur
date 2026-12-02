/**
 * Ausgeben: Einsatztranskript (.docx), Dokumentvariablen (.xlsx), Begleitprotokoll (.csv) und Montagevideo in einen Ordner.
 *
 * Einordnung: letzter Schritt der App. Die Oberfläche löst die Ausgabe über IPC aus;
 * `apps/desktop/src/main/export.ts` wählt Ordner und Einstellungen und ruft `exportSession` auf. Diese Datei legt
 * Reihenfolge und Dateinamen fest und schreibt die Tabellen selbst; die übrigen Dateien bauen eigene Module:
 * `packages/media/src/session-transcript.ts` (Inhalt), `docx.ts`, `montage-video.ts`, `fcpxml.ts`, `viewer/html.ts`,
 * `readme.ts`. Was die Oberfläche zeichnen muss (Einblendungen, PDF-Seiten), kommt als Rückruf herein (`overlay`,
 * `renderImage`).
 */
import { existsSync } from "node:fs";
import { mkdir, mkdtemp, rm, stat, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve, sep } from "node:path";
import {
  formatClock,
  formatDuration,
  sessionSegments,
  type DatasetInfo,
  type Id,
  type MontageMode,
  type ProjectStore,
  type Source,
} from "@feldspur/core";
import { levelText, sessionLevels } from "./analyze.ts";
import { unpackEnvelope, type AudioLevel } from "./audio.ts";
import { sessionTranscriptDocx } from "./docx.ts";
import { montageFcpxml } from "./fcpxml.ts";
import { DEFAULT_FORMAT, type MontageFormat } from "./layout.ts";
import {
  planPieces,
  renderMontage,
  type MontagePosition,
  type MontageResult,
  type OverlayRenderer,
} from "./montage-video.ts";
import {
  buildSessionTranscript,
  type ImageRef,
  type SessionTranscript,
  type SessionTranscriptContext,
  type SessionTranscriptEntry,
} from "./session-transcript.ts";
import { canRenderStill, jpegSize, renderStill, type Still } from "./stills.ts";
import { excelCsv } from "./csv.ts";
import { exportReadmeHtml } from "./readme.ts";
import { describeExport, MANIFEST_NAME, README_NAME, RO_CRATE_NAME } from "./dataset.ts";
import { roCrateJson } from "./ro-crate.ts";
import {
  copyOriginals,
  ensureSpace,
  ORIGINALS_DIR,
  planOriginals,
  pruneOriginalsDir,
  type CopyResult,
} from "./originals-copy.ts";
import { sha256File } from "./hash.ts";
import { log, logSince, logSize } from "./log.ts";
import { sessionTranscriptHtml } from "./viewer/html.ts";
import { xlsx, type Cell } from "./xlsx.ts";
import { ensureWritable, ExportPrecheckError, friendlyWriteError, friendlyWriteErrorIn } from "./write-check.ts";
import { nowIso } from "@feldspur/core/time";

export interface ExportOptions {
  /** Ohne Video geht es schnell; nützlich zum Prüfen des Einsatztranskripts. */
  video?: boolean;
  /** Zeichnet Uhrzeit, Leisten und Tafeltexte ins Video (in der App über die Oberfläche). */
  overlay?: OverlayRenderer;
  onProgress?: (step: string, done: number, total: number) => void;
  /**
   * Dateien dieser Ausgabe mit ihrem Stand (Issue #199), in der Reihenfolge, in der sie entstehen; bei jeder Änderung
   * die ganze Liste. Die Kopien der Originale stehen als ein Eintrag `Originale/`.
   */
  onFiles?: (files: ExportFileProgress[]) => void;
  /** Stelle der laufenden Montage (Abschnitt, Uhrzeit des Feldtags). */
  onMontagePosition?: (at: MontagePosition) => void;
  /** Die Vorabprüfung ist durch, gleich entsteht die erste Datei im Zielordner. */
  onWriting?: () => void;
  /**
   * Dateien der letzten Ausgabe dieses Einsatzes im selben Ordner (#227). Was davon diesmal nicht entsteht (etwa das
   * Montagevideo oder die Prüfsummenliste, wenn sie abgewählt sind), wird vor dem Schreiben entfernt, damit der Ordner
   * nicht zwei Fassungen mischt. Dasselbe gilt ohne diese Liste für alle Namen, die eine Ausgabe mit diesem Dateinamen
   * schreiben könnte (etwa nach einer abgebrochenen Ausgabe). Andere Dateien im Ordner bleiben unberührt.
   */
  previousFiles?: readonly string[];
  /** Zusätzlich eine Schnittliste für DaVinci Resolve (FCPXML) mit Standbildern daneben. */
  resolve?: boolean;
  /** Zwischenspeicher für fertige Videoabschnitte (je Einsatz ein eigener Ordner). */
  cacheDir?: string;
  /** Alles in Echtzeit (Standard) oder Episoden mit kurzen Tafeln dazwischen. */
  mode?: MontageMode;
  /** Episoden auch in Echtzeit benennen (siehe SessionTranscriptOptions.episodes). */
  episodes?: boolean;
  /** Ton aller laufenden Geräte übereinander (Standard) oder nur die Hauptquelle. */
  audioMix?: "all" | "main";
  /** Nach der Mischung je Gerät eine eigene Tonspur ins Montagevideo (ab zwei Geräten mit Ton). */
  deviceTracks?: boolean;
  /** Auflösung und Bildrate des Montagevideos (Issue #250); gilt auch für Schnittliste und Viewer. */
  format?: MontageFormat;
  /** Viewer (.html) neben dem Montagevideo: Einsatztranskript synchron zum Video im Browser (nur mit Video). */
  viewer?: boolean;
  /** LIESMICH.html in den Ordner: was darin liegt, wie man zitiert, Tabelle für den Methodenteil (Issues #130, #149). */
  readme?: boolean;
  /** Zeile zur Software (Version, DOI) für die LIESMICH; die App liefert sie. */
  software?: string;
  /**
   * Änderungsprotokoll dieses Einsatzes als fertige CSV (Issue #204); die App liefert es, weil Bereiche und Felder dort
   * lesbar gemacht werden. Ohne Wert entfällt die Datei.
   */
  changeLog?: string;
  /** Prüfsummenliste aller Dateien der Ausgabe als letzte Datei (Issue #204). */
  manifest?: boolean;
  /** Metadaten als RO-Crate (`ro-crate-metadata.json`, Issue #206), nach der LIESMICH. */
  roCrate?: boolean;
  /** Angaben zum Datensatz, schon aus Projekt und Einsatz zusammengeführt (`mergeDataset`); für LIESMICH und Metadaten. */
  dataset?: DatasetInfo;
  /**
   * Kopien der Originale nach `Originale/<Gerät>/` (Issue #208), jede gegen ihre Prüfsumme geprüft. Vorher wird der
   * Platz geprüft; reicht er nicht, bricht die Ausgabe mit `ExportPrecheckError` ab, bevor sie etwas schreibt.
   */
  originals?: boolean;
  /**
   * Mit den Originalen auch eine Kopie der Projektdatei in den Ordner; Standard: ja. Der Projektordner (Issue #209)
   * schaltet sie je Einsatz aus und legt eine einzige Kopie für alle Einsätze daneben.
   */
  projectFile?: boolean;
  /** Feldspur mit Version und Adresse für die Metadaten; die App liefert sie. */
  softwareRef?: { version: string; url: string };
  /** Zeitpunkt der Ausgabe (ISO 8601) für die Metadaten; Standard: jetzt. */
  exportedAt?: string;
  /**
   * Bilder, die ffmpeg nicht lesen kann (PDF-Seiten), als JPEG liefern. In der App zeichnet
   * die Oberfläche sie mit pdf.js; ohne diese Hilfe fehlen solche Ausschnitte.
   */
  renderImage?: (src: Source, ref: ImageRef) => Promise<Buffer | null>;
  /**
   * Abbrechen: exportSession wirft dann einen AbortError (laufende ffmpeg-Prozesse werden beendet).
   * Fertige Videoabschnitte bleiben im cacheDir; im Ausgabeordner können einzelne Dateien fehlen.
   */
  signal?: AbortSignal;
}

/**
 * Stand einer Datei während der Ausgabe: steht noch aus, entsteht gerade, liegt fertig im Ordner, oder lag schon
 * unverändert aus der letzten Ausgabe dort („kept“, nur bei den Kopien der Originale). Fertig heißt: vollständig
 * geschrieben.
 */
export type ExportFileState = "pending" | "active" | "done" | "kept";

export interface ExportFileProgress {
  /** Name im Ausgabeordner; `Originale/` für alle Kopien der Originale zusammen. */
  name: string;
  state: ExportFileState;
}

export interface ExportResult {
  dir: string;
  /** Namen der geschriebenen Dateien, relativ zu `dir`, in der Reihenfolge des Schreibens. */
  files: string[];
  /** Länge der Montage in ms (auch ohne Montagevideo). */
  durationMs: number;
}

/** Dateiname ohne Zeichen, die Windows oder macOS stören. */
export function safeName(s: string): string {
  return (
    s
      .normalize("NFC")
      // eslint-disable-next-line no-control-regex -- Steuerzeichen sind in Dateinamen unzulässig
      .replace(/[\\/:*?"<>|\u0000-\u001f]+/g, " ")
      .replace(/\s+/g, "_")
      .replace(/^[._]+/, "")
      .slice(0, 80)
      .replace(/[^._][._]*$/, (m) => m[0]!) || "Einsatz"
  );
}

/**
 * Dokumentvariablen für MAXQDA (Variablen › Dokumentvariablen importieren): erste Spalten Dokumentgruppe und
 * Dokumentname, danach je Variable eine Spalte. Der Dokumentname ist der Name, den MAXQDA beim Import des
 * Einsatztranskripts vergibt (Dateiname ohne Endung); die Gruppe bleibt leer und lässt sich in Excel nachtragen.
 */
export function documentVariables(transcript: SessionTranscript, documentName: string): Cell[][] {
  const h = transcript.header;
  const placed = new Set(
    transcript.input.sources.filter((s) => transcript.resolved.placements.has(s.id)).map((s) => s.deviceId),
  );
  const devices = transcript.input.devices.filter((d) => placed.has(d.id)).map((d) => d.label);
  // Beginn und Ende des Einsatzes, nicht des Videos: Der Nachlauf nach dem letzten Ereignis zählt nicht mit.
  const first = sessionSegments(transcript.plan)[0];
  const last = sessionSegments(transcript.plan).at(-1);
  const vars: [string, Cell][] = [
    ["Einsatz", h.title],
    ["Datum", h.date],
    ["Ort", h.place],
    ["Zeitzone", transcript.input.session.timeZone],
    ["Forschende", h.researchers.join(", ")],
    ["Geräte", devices.join(", ")],
    ["Referenzuhr", h.reference ?? ""],
    ["Quellen", h.sources.length],
    // Nur mit Kontext: So bleiben Ausgaben ohne Kontext Zeichen für Zeichen wie vor Issue #108.
    ...(h.contextCount ? [["Kontextstücke", h.contextCount] as [string, Cell]] : []),
    ["Beginn", first ? formatClock(first.fromMs) : ""],
    ["Ende", last ? formatClock(last.toMs) : ""],
    ["Videolänge (Min.)", Math.round(transcript.plan.durationMs / 6000) / 10],
    ["Montage", h.modeLabel],
    ["Montage-ID", h.montageId],
  ];
  for (const [k, v] of Object.entries(h.extra)) {
    // Eigene Felder dürfen eingebaute nicht überschreiben; MAXQDA erlaubt höchstens 63 Zeichen im Namen.
    const name = (vars.some(([n]) => n === k) ? `${k} (Einsatz)` : k).slice(0, 63);
    if (k.trim()) vars.push([name, v]);
  }
  return [
    ["Dokumentgruppe", "Dokumentname", ...vars.map(([k]) => k)],
    ["", documentName, ...vars.map(([, v]) => v)],
  ];
}

/**
 * Gemeinsamer Namensanfang aller Dateien einer Ausgabe: „Feldtag_{Datum}_{Titel}“, nach Episoden geschnitten mit
 * „_Episoden“. Ist zugleich der Dokumentname in MAXQDA (siehe `documentVariables`).
 */
export function baseName(transcript: SessionTranscript): string {
  const base = `Feldtag_${transcript.header.date}_${safeName(transcript.header.title)}`;
  return transcript.plan.mode === "episodes" ? `${base}_Episoden` : base;
}

/**
 * Begleitprotokoll: Nachweis je Quelle (Semikolon, UTF-8 mit BOM für Excel). Eine Zeile je Quelle des Einsatzes,
 * auch für solche ohne Lage auf der Zeitachse. Ohne `levels` steht bei der Lautstärke überall „unverändert“.
 */
export function protocolCsv(
  store: ProjectStore,
  transcript: SessionTranscript,
  levels: Map<Id, AudioLevel | null> = new Map(),
): string {
  const { input, resolved } = transcript;
  const devices = new Map(input.devices.map((d) => [d.id, d]));
  const persons = new Map(store.listPersons().map((p) => [p.id, p.name]));
  const head = [
    "Kurzzeichen",
    "Art",
    "Datei",
    "Originalpfad",
    "SHA-256",
    "Gerät",
    "Person",
    "Beginn (Uhrzeit)",
    "Ende (Uhrzeit)",
    "Unsicherheit",
    "Zeit stammt aus",
    "Uhrkorrektur",
    "Im Montagevideo ab",
    "Teil von",
    "setzt fort",
    "Lautstärke im Montagevideo",
  ];
  // Kontext (Issue #108): eigene Spalten nur, wenn es Kontext gibt.
  const withContext = transcript.context.length > 0;
  const pieces = new Map(transcript.context.map((c) => [c.key, c]));
  const entriesOf = (s: Source) => {
    const parts = new Set([s.id, ...input.sources.filter((x) => x.partOf === s.id).map((x) => x.id)]);
    return input.diaryEntries.filter((e) => e.regions.some((r) => parts.has(r.sourceId)));
  };
  const roleOf = (s: Source): string => {
    const main = s.partOf ? input.sources.find((x) => x.id === s.partOf) : s;
    if (!main) return "";
    if (main.kind !== "diary") return main.role === "context" ? "Kontext" : "Chronologie";
    const roles = new Set(entriesOf(main).map((e) => e.role));
    if (roles.has("context") && roles.has("timeline")) return "Chronologie und Kontext";
    return roles.has("context") ? "Kontext" : "Chronologie";
  };
  const contextOf = (s: Source): { names: string; made: string } => {
    if (s.partOf) return { names: "", made: "" };
    const keys = s.kind === "diary" ? entriesOf(s).map((e) => `entry:${e.id}`) : [`source:${s.id}`];
    const found = keys.flatMap((k) => (pieces.has(k) ? [pieces.get(k)!] : []));
    const made = [
      ...new Set(
        found.map((c) =>
          c.key.startsWith("source:")
            ? s.contextMade
            : (input.diaryEntries.find((e) => `entry:${e.id}` === c.key)?.contextMade ?? ""),
        ),
      ),
    ].filter(Boolean);
    return {
      names: found.map((c) => `${c.position}: ${c.head.replace(/^Kontext · /, "")}`).join("; "),
      made: made.join("; "),
    };
  };
  const contextResting = new Map(transcript.resolved.context.map((c) => [c.sourceId ?? "", c.wouldStartMs]));
  if (withContext) head.push("Rolle", "Kontext", "Kontext entstanden");
  const label = (id: Id | null) => (id ? (input.sources.find((s) => s.id === id)?.label ?? "") : "");
  const rows = input.sources.map((s) => {
    const p = resolved.placements.get(s.id);
    const d = s.deviceId ? devices.get(s.deviceId) : undefined;
    const at = p ? transcript.plan.toMontage(p.startMs, s.id) : null;
    return [
      s.label,
      s.kind,
      s.fileName,
      s.originalPath,
      s.sha256,
      d?.label ?? "",
      d?.personId ? (persons.get(d.personId) ?? "") : "",
      p ? formatClock(p.startMs) : "",
      p && p.endMs !== p.startMs ? formatClock(p.endMs) : "",
      p ? `± ${formatDuration(p.uncertaintyMs)}` : "",
      p?.basis.detail ??
        (withContext && roleOf(s) === "Kontext"
          ? `Kontext, bewusst ohne Uhrzeit${contextResting.get(s.id) != null ? ` (Lage ${formatClock(contextResting.get(s.id)!)} ruht)` : ""}`
          : "keine Zeit"),
      p && p.deviceCorrectionMs ? formatDuration(p.deviceCorrectionMs, { sign: true }) : "",
      at === null ? "" : formatDuration(at),
      label(s.partOf),
      label(s.follows),
      s.kind === "audio" || s.kind === "video" ? levelText(levels.get(s.id)) : "",
      ...(withContext ? [roleOf(s), contextOf(s).names, contextOf(s).made] : []),
    ];
  });
  return excelCsv([head, ...rows]);
}

/** Standbild: Rasterbilder über ffmpeg, PDF-Seiten über die Oberfläche (falls verfügbar). */
async function stillOf(
  src: Source,
  ref: ImageRef,
  work: string,
  name: string,
  opts: ExportOptions,
): Promise<Still | null> {
  if (canRenderStill(src)) {
    log("ausgabe", `Standbild ${name} aus ${src.originalPath}`);
    return renderStill(src, ref, work, { name, signal: opts.signal });
  }
  if (!opts.renderImage) {
    log("ausgabe", `kein Standbild für ${src.originalPath} (Format ohne Vorschau)`);
    return null;
  }
  log("ausgabe", `Standbild ${name} aus ${src.originalPath} über die Oberfläche`);
  const data = await opts.renderImage(src, ref).catch(() => null);
  const size = data && jpegSize(data);
  if (!data || !size) log("ausgabe", `  Standbild ${name} fehlgeschlagen`);
  return data && size ? { data, ...size } : null;
}

/** Schreibt eine Ausgabedatei und vermerkt sie im Protokoll. */
async function writeOut(path: string, data: string | Uint8Array, what: string): Promise<void> {
  await writeFile(path, data, typeof data === "string" ? "utf8" : undefined);
  log(
    "ausgabe",
    `schreibt ${what} ${path} (${logSize(typeof data === "string" ? Buffer.byteLength(data) : data.byteLength)})`,
  );
}

/** Pfad einer Ausgabedatei im Zielordner; bricht ab, falls ein Name doch aus dem Ordner herausführen würde. */
function outPath(outDir: string, name: string): string {
  const dir = resolve(outDir);
  const path = resolve(dir, name);
  if (!path.startsWith(dir + sep)) throw new Error(`Ungültiger Dateiname für die Ausgabe: ${name}`);
  return path;
}

/**
 * Einen Einsatz (`FieldSession`) nach `outDir` ausgeben. Ablauf: Einsatztranskript rechnen, Zielordner prüfen (bis
 * hierhin ist nichts geschrieben; Fehler kommen als `ExportPrecheckError`), Reste früherer Ausgaben entfernen,
 * Standbilder, Lautstärke, Montagevideo, dann die Dokumente; LIESMICH und Prüfsummenliste zuletzt.
 * Zwischendateien liegen in einem eigenen Ordner im Temp-Verzeichnis, der am Ende wieder verschwindet.
 */
/**
 * Name der Kopie der Projektdatei im Ausgabeordner: der Projektname mit Endung `.feldspur`. Sie enthält Pfade des
 * eigenen Rechners; geöffnet findet „Originale suchen“ die Kopien unter `Originale/` über ihre Prüfsumme.
 */
export function projectFileName(store: ProjectStore): string {
  return `${safeName(store.getMeta("name") || "Projekt")}.feldspur`;
}

export async function exportSession(
  store: ProjectStore,
  sessionId: Id,
  outDir: string,
  opts: ExportOptions = {},
): Promise<ExportResult> {
  const { signal } = opts;
  signal?.throwIfAborted();
  const transcript = buildSessionTranscript(store, sessionId, { mode: opts.mode, episodes: opts.episodes });
  if (transcript.plan.durationMs <= 0)
    throw new Error(
      transcript.context.length
        ? "Nichts auszugeben: Keine Quelle liegt auf der Zeitachse. Kontext allein ergibt kein Einsatztranskript."
        : "Nichts zu exportieren: keine Quelle hat eine Uhrzeit",
    );
  const base = baseName(transcript);
  // planned: was diese Ausgabe schreibt. possible: was eine Ausgabe mit anderen Einstellungen hier geschrieben hätte.
  // leftover: was davon (oder von der letzten Ausgabe) diesmal nicht entsteht und deshalb entfernt wird.
  // Kopien der Originale (Issue #208): alle Quellen des Einsatzes, wie im Begleitprotokoll.
  const copies = opts.originals ? planOriginals(transcript.input.sources, transcript.input.devices) : [];
  // Mit den Originalen auch die Projektdatei (Zuri 27.11.2026): Rohmaterial und Arbeitsstand liegen dann beisammen.
  const project = opts.originals && opts.projectFile !== false ? projectFileName(store) : null;
  const planned = [
    ...copies.map((c) => c.path),
    ...(opts.video !== false ? [`${base}.mp4`] : []),
    ...(opts.video !== false && opts.viewer ? [`${base}.html`] : []),
    ...(opts.resolve ? [`${base}_Resolve.fcpxml`] : []),
    `${base}.docx`,
    `${base}_Variablen.xlsx`,
    `${base}_Begleitprotokoll.csv`,
    ...(opts.changeLog !== undefined ? [`${base}_Aenderungsprotokoll.csv`] : []),
    ...(project ? [project] : []),
    ...(opts.readme ? [README_NAME] : []),
    ...(opts.roCrate ? [RO_CRATE_NAME] : []),
    ...(opts.manifest ? [MANIFEST_NAME] : []),
  ];
  const possible = [
    `${base}.mp4`,
    `${base}.html`,
    `${base}_Resolve.fcpxml`,
    `${base}_Aenderungsprotokoll.csv`,
    README_NAME,
    RO_CRATE_NAME,
    MANIFEST_NAME,
  ];
  const plannedSet = new Set(planned);
  const leftover = [...new Set([...(opts.previousFiles ?? []), ...possible])].filter((f) => !plannedSet.has(f));
  const started = performance.now();
  log(
    "ausgabe",
    `beginnt ${base} nach ${outDir} (Montagevideo ${opts.video !== false ? "ja" : "nein"}, Viewer ${opts.viewer ? "ja" : "nein"}, Originale ${opts.originals ? `ja (${copies.length})` : "nein"}, LIESMICH ${opts.readme ? "ja" : "nein"}, Metadaten ${opts.roCrate ? "ja" : "nein"}, Änderungsprotokoll ${opts.changeLog !== undefined ? "ja" : "nein"}, Prüfsummen ${opts.manifest ? "ja" : "nein"}, Schnittliste ${opts.resolve ? "ja" : "nein"}, ${transcript.entries.length} Einträge, ${formatDuration(transcript.plan.durationMs)})`,
  );
  try {
    await mkdir(outDir, { recursive: true });
    // Gesperrte oder schreibgeschützte Dateien (z. B. noch in Word offen) sofort melden, nicht erst nach dem Video.
    await ensureWritable([...planned, ...leftover].map((name) => outPath(outDir, name)));
    // Die offene Projektdatei liegt selbst im Ordner und hieße wie ihre Kopie: vor der langen Arbeit sagen.
    if (project && resolve(outPath(outDir, project)) === resolve(store.path))
      throw new Error(
        `Die Projektdatei liegt selbst in diesem Ordner und kann nicht durch ihre Kopie ersetzt werden. Wähle einen anderen Ordner oder gib ohne Originale und Projektdatei aus.`,
      );
    if (copies.length) {
      // Platz nur für Kopien, die nicht schon aus der letzten Ausgabe daliegen.
      const previous = new Set(opts.previousFiles ?? []);
      const needed = copies
        .filter((c) => !(previous.has(c.path) && existsSync(outPath(outDir, c.path))))
        .reduce((n, c) => n + c.source.sizeBytes, 0);
      await ensureSpace(outDir, needed);
    }
  } catch (e) {
    // Noch nichts geschrieben: eigene Klasse, damit die App den Stand einer früheren Ausgabe behält.
    const friendly = friendlyWriteError(e, outDir);
    log("ausgabe", `Vorprüfung gescheitert: ${friendly instanceof Error ? friendly.message : String(friendly)}`);
    throw new ExportPrecheckError(friendly instanceof Error ? friendly.message : String(friendly), { cause: e });
  }
  opts.onWriting?.();
  // Liste der Dateien in der Reihenfolge, in der sie unten entstehen (Issue #199).
  const order = [
    ...(copies.length ? [`${ORIGINALS_DIR}/`] : []),
    ...(opts.video !== false ? [`${base}.mp4`] : []),
    ...(opts.resolve ? [`${base}_Resolve.fcpxml`] : []),
    `${base}.docx`,
    ...(opts.video !== false && opts.viewer ? [`${base}.html`] : []),
    `${base}_Variablen.xlsx`,
    `${base}_Begleitprotokoll.csv`,
    ...(opts.changeLog !== undefined ? [`${base}_Aenderungsprotokoll.csv`] : []),
    ...(project ? [project] : []),
    ...(opts.readme ? [README_NAME] : []),
    ...(opts.roCrate ? [RO_CRATE_NAME] : []),
    ...(opts.manifest ? [MANIFEST_NAME] : []),
  ];
  const files: string[] = [];
  const fileState = new Map<string, ExportFileState>(order.map((f) => [f, "pending"]));
  const mark = (name: string, state: ExportFileState) => {
    if (!fileState.has(name)) return;
    fileState.set(name, state);
    opts.onFiles?.(order.map((f) => ({ name: f, state: fileState.get(f)! })));
  };
  opts.onFiles?.(order.map((f) => ({ name: f, state: "pending" })));
  // Geschrieben: in die Ergebnisliste und als fertig melden. Ab dem Einsatztranskript entstehen die Dateien ohne
  // Zwischenschritte nacheinander; dort ist die nächste ausstehende ab jetzt in Arbeit. Davor (Originale, Standbilder,
  // Pegel, Montagevideo) setzen die Schritte selbst, was gerade entsteht.
  let inSequence = false;
  const wrote = (name: string) => {
    if (!fileState.has(name)) log("ausgabe", `Datei fehlt in der Liste für den Fortschritt: ${name}`);
    files.push(name);
    mark(name, "done");
    const next = inSequence ? order.find((f) => fileState.get(f) === "pending") : undefined;
    if (next) mark(next, "active");
  };
  const work = await mkdtemp(join(tmpdir(), "feldspur-export-"));
  log("ausgabe", `Zielordner beschreibbar; Arbeitsordner ${work}`);
  try {
    // Was im Ordner liegt, kann selbst ein Original sein (Projekt aus dem Ausgabeordner geöffnet, Kopien als Originale
    // verknüpft): Solche Dateien räumt die Ausgabe nie weg, auch wenn sie diesmal nicht dazugehören.
    const originals = new Set(transcript.input.sources.map((s) => resolve(s.originalPath)));
    for (const f of leftover) {
      const path = outPath(outDir, f);
      if (!existsSync(path)) continue;
      if (originals.has(resolve(path))) {
        log("ausgabe", `bleibt liegen, weil es das Original einer Quelle ist: ${f}`);
        continue;
      }
      if (resolve(path) === resolve(store.path)) {
        log("ausgabe", `bleibt liegen, weil es die offene Projektdatei ist: ${f}`);
        continue;
      }
      await rm(path, { force: true });
      log("ausgabe", `entfernt ${f} aus einer früheren Ausgabe (diesmal nicht dabei)`);
    }
    if (opts.previousFiles?.some((f) => f.startsWith(`${ORIGINALS_DIR}/`))) await pruneOriginalsDir(outDir);
    // Originale zuerst: Das dauert am längsten, und LIESMICH, Metadaten und Prüfsummenliste müssen die Kopien kennen.
    let copied: CopyResult = { files: [], kept: [], missing: [] };
    if (copies.length) {
      for (const c of copies) outPath(outDir, c.path);
      mark(`${ORIGINALS_DIR}/`, "active");
      copied = await copyOriginals(outDir, copies, {
        previousFiles: opts.previousFiles,
        signal,
        onProgress: (done, total) => opts.onProgress?.("Originale kopieren", done, total),
      });
      // „Unverändert übernommen“ nur, wenn wirklich Kopien daliegen und keine neu kopiert wurde.
      const allKept = copied.files.length > 0 && copied.kept.length === copied.files.length;
      mark(`${ORIGINALS_DIR}/`, allKept ? "kept" : "done");
    }
    const sources = new Map(transcript.input.sources.map((s) => [s.id, s]));
    const withImages = transcript.entries.filter((e) => e.images.length);
    const stills = new Map<SessionTranscriptEntry, (Still | null)[]>();
    let n = 0;
    for (const [i, e] of withImages.entries()) {
      signal?.throwIfAborted();
      opts.onProgress?.("Standbilder", i, withImages.length);
      const list: (Still | null)[] = [];
      for (const ref of e.images) {
        const src = sources.get(ref.sourceId);
        list.push(src ? await stillOf(src, ref, work, `still-${++n}`, opts) : null);
      }
      stills.set(e, list);
    }
    const contextStills = new Map<SessionTranscriptContext, (Still | null)[]>();
    for (const c of transcript.context) {
      signal?.throwIfAborted();
      const list: (Still | null)[] = [];
      for (const ref of c.images) {
        const src = sources.get(ref.sourceId);
        list.push(src ? await stillOf(src, ref, work, `still-${++n}`, opts) : null);
      }
      contextStills.set(c, list);
    }

    files.push(...copied.files);
    const media = `${base}.mp4`;
    // Pegel nur für das Montagevideo neu messen (dekodiert ganze Dateien); ohne Video gilt, was schon gemessen ist.
    // Die App misst schon vor den Standbildern (`apps/desktop/src/main/export.ts`); hier bleibt nur, was dabei nicht
    // lesbar war. Der Schritt wird dann ein zweites Mal gemeldet, die Oberfläche hält den Fortschritt fest.
    const levels = await sessionLevels(store, sessionId, {
      measureMissing: opts.video !== false,
      signal,
      onProgress: (done, total) => opts.onProgress?.("Lautstärke messen", done, total),
    });
    let montage: MontageResult | null = null;
    if (opts.video !== false) {
      mark(media, "active");
      montage = await renderMontage(transcript, outPath(outDir, media), {
        workDir: work,
        overlay: opts.overlay,
        cacheDir: opts.cacheDir,
        audioMix: opts.audioMix,
        deviceTracks: opts.deviceTracks,
        format: opts.format,
        levels,
        signal,
        onProgress: (done, total) => opts.onProgress?.("Montagevideo", done, total),
        onPosition: opts.onMontagePosition,
      });
      wrote(media);
    }

    if (opts.resolve) {
      mark(`${base}_Resolve.fcpxml`, "active");
      const format = opts.format ?? DEFAULT_FORMAT;
      const xml = montageFcpxml(transcript, planPieces(transcript, format.fps), {
        projectName: base,
        audioMix: opts.audioMix,
        format,
      });
      await writeOut(outPath(outDir, `${base}_Resolve.fcpxml`), xml, "Schnittliste");
      wrote(`${base}_Resolve.fcpxml`);
    }

    signal?.throwIfAborted();
    opts.onProgress?.("Einsatztranskript", 0, 1);
    mark(`${base}.docx`, "active");
    inSequence = true;
    const docx = await sessionTranscriptDocx(transcript, { mediaFileName: media, stills, contextStills });
    await writeOut(outPath(outDir, `${base}.docx`), docx, "Einsatztranskript");
    wrote(`${base}.docx`);
    if (montage && opts.viewer) {
      opts.onProgress?.("Viewer", 0, 1);
      const html = sessionTranscriptHtml(transcript, {
        mediaFileName: media,
        stills,
        contextStills,
        audioTracks: montage.audioTracks,
        fps: opts.format?.fps,
        // Wellenform der Gerätespuren aus der Tonspur-Analyse; ohne Analyse bleibt die Aufnahme ein glatter Balken.
        envelopes: new Map(
          store.listAudioAnalyses(sessionId).map((a) => [a.sourceId, unpackEnvelope(a.envelope, a.envelopeRate)]),
        ),
      });
      await writeOut(outPath(outDir, `${base}.html`), html, "Viewer");
      wrote(`${base}.html`);
    }
    await writeOut(
      outPath(outDir, `${base}_Variablen.xlsx`),
      xlsx(documentVariables(transcript, base), "Dokumentvariablen"),
      "Dokumentvariablen",
    );
    wrote(`${base}_Variablen.xlsx`);
    await writeOut(
      outPath(outDir, `${base}_Begleitprotokoll.csv`),
      protocolCsv(store, transcript, levels),
      "Begleitprotokoll",
    );
    wrote(`${base}_Begleitprotokoll.csv`);
    if (opts.changeLog !== undefined) {
      await writeOut(outPath(outDir, `${base}_Aenderungsprotokoll.csv`), opts.changeLog, "Änderungsprotokoll");
      wrote(`${base}_Aenderungsprotokoll.csv`);
    }
    if (project) {
      // Eine in sich stimmige Kopie, auch während das Projekt offen ist (VACUUM INTO), mit dem Stand beim Ausgeben.
      store.backupTo(outPath(outDir, project));
      log("ausgabe", `Projektdatei kopiert: ${project}`);
      wrote(project);
    }
    // LIESMICH und Metadaten beschreiben dieselbe Ausgabe aus einem Datenobjekt (Issue #206). Beide stehen nach allen
    // Inhalten, damit sie jede Datei der Ausgabe nennen, auch sich selbst und die Prüfsummenliste.
    const copyOf = new Map(
      copies.filter((c) => copied.files.includes(c.path)).map((c) => [c.source.id, c.path] as const),
    );
    const description = describeExport(transcript, {
      copies: copyOf,
      dataset: opts.dataset,
      persons: store.listPersons(),
      files: [...files, ...(opts.readme ? [README_NAME] : []), ...(opts.manifest ? [MANIFEST_NAME] : [])],
      format: opts.format,
    });
    if (opts.readme) {
      const html = exportReadmeHtml(transcript, {
        files: [
          ...files,
          README_NAME,
          ...(opts.roCrate ? [RO_CRATE_NAME] : []),
          ...(opts.manifest ? [MANIFEST_NAME] : []),
        ],
        video: opts.video !== false,
        format: opts.format,
        software: opts.software,
        description,
        missingOriginals: copied.missing.map((x) => x.label),
      });
      await writeOut(outPath(outDir, README_NAME), html, "LIESMICH");
      wrote(README_NAME);
    }
    if (opts.roCrate) {
      // Größen der schon geschriebenen Dateien; die Prüfsummenliste entsteht erst danach und steht ohne Größe da.
      const sizes = new Map<string, number>();
      for (const f of files) sizes.set(f, (await stat(outPath(outDir, f))).size);
      const json = roCrateJson(description, {
        exportedAt: opts.exportedAt ?? nowIso(),
        sizes,
        software: opts.softwareRef,
      });
      await writeOut(outPath(outDir, RO_CRATE_NAME), json, "Metadaten");
      wrote(RO_CRATE_NAME);
    }
    if (opts.manifest) {
      // Ganz zuletzt: Prüfsummen aller anderen Dateien, im Format von sha256sum (prüfbar mit `sha256sum -c`).
      const lines: string[] = [];
      // Kopien der Originale sind beim Kopieren schon gegen ihre Prüfsumme geprüft: nicht ein zweites Mal lesen.
      const known = new Map(copies.map((c) => [c.path, c.source.sha256]));
      for (const [i, f] of files.entries()) {
        opts.onProgress?.("Prüfsummen", i, files.length);
        lines.push(`${known.get(f) ?? (await sha256File(outPath(outDir, f), { signal }))}  ${f}`);
      }
      await writeOut(outPath(outDir, MANIFEST_NAME), lines.join("\n") + "\n", "Prüfsummenliste");
      wrote(MANIFEST_NAME);
    }
    opts.onProgress?.("Fertig", 1, 1);
    log("ausgabe", `fertig nach ${logSince(started)}: ${files.join(", ")}`);
    return { dir: outDir, files, durationMs: transcript.plan.durationMs };
  } catch (e) {
    log("ausgabe", `abgebrochen nach ${logSince(started)}: ${e instanceof Error ? e.message : String(e)}`);
    throw friendlyWriteErrorIn(e, outDir);
  } finally {
    // Nach einem Abbruch hält ffmpeg unter Windows Dateien im Arbeitsordner noch kurz offen (EBUSY). Mehrmals
    // versuchen; scheitert das Aufräumen trotzdem, bleibt der Ordner im Temp-Verzeichnis, statt den eigentlichen
    // Fehler oder Abbruch zu verdecken.
    await rm(work, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 }).then(
      () => log("ausgabe", `Arbeitsordner entfernt`),
      (e: unknown) => log("ausgabe", `Arbeitsordner bleibt liegen (${e instanceof Error ? e.message : String(e)})`),
    );
  }
}
