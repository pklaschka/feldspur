/**
 * Export: session transcript (.docx), document variables (.xlsx), companion log (.csv) and montage video into one
 * folder.
 *
 * Context: last step of the app. The UI triggers the export via IPC; `apps/desktop/src/main/export.ts` chooses folder
 * and settings and calls `exportSession`. This file fixes order and file names and writes the tables itself; the other
 * files are built by their own modules: `packages/media/src/session-transcript.ts` (content), `docx.ts`,
 * `montage-video.ts`, `fcpxml.ts`, `viewer/html.ts`, `readme.ts`. What the UI has to draw (overlays, PDF pages) comes
 * in as a callback (`overlay`, `renderImage`).
 */
import { planShots } from "./montage-shots.ts";
import { existsSync } from "node:fs";
import { mkdir, mkdtemp, rm, stat, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve, sep } from "node:path";
import {
  toPlainTimeString,
  formatDuration,
  getSessionSegments,
  type DatasetInfo,
  type ExportRecord,
  type Id,
  type KeptFileKeys,
  type MontageMode,
  type Person,
  type ProjectStore,
  type Source,
  type AppliedVolume,
} from "@feldspur/core";
import { formatAppliedVolumeText, getSessionAppliedVolumes } from "./analyze.ts";
import { unpackEnvelope } from "./audio.ts";
import { createSessionTranscriptDocx } from "./docx.ts";
import { createMontageFcpxml } from "./fcpxml.ts";
import { DEFAULT_FORMAT, type MontageFormat } from "./layout.ts";
import {
  getExportFileKind,
  type ExportFileProgress,
  type ExportFileState,
  type ExportSpaceNeed,
} from "./export-files.ts";
import type { ExportStep } from "./export-steps.ts";
import { renderMontage, type MontagePosition, type MontageResult, type OverlayRenderer } from "./montage-video.ts";
import {
  createSessionTranscript,
  type ImageRef,
  type SessionTranscript,
  type SessionTranscriptContext,
  type SessionTranscriptEntry,
} from "./session-transcript.ts";
import { canRenderStill, getJpegSize, renderStill, type Still } from "./stills.ts";
import { formatExcelCsv } from "./csv.ts";
import { exportReadmeHtml } from "./readme.ts";
import { getExportDescription, MANIFEST_NAME, README_NAME, RO_CRATE_NAME } from "./dataset.ts";
import { createRoCrateJson } from "./ro-crate.ts";
import {
  copyOriginals,
  ensureSpace,
  ORIGINALS_DIR,
  planOriginals,
  pruneOriginalsDir,
  type CopyResult,
} from "./originals-copy.ts";
import { computeFileSha256 } from "./hash.ts";
import { log, logSince, logSize } from "./log.ts";
import { formatSessionTranscriptHtml } from "./viewer/html.ts";
import { createXlsx, type Cell } from "./xlsx.ts";
import { ensureWritable, toFriendlyWriteError, toFriendlyWriteErrorIn } from "./write-check.ts";
import { getNowIso } from "@feldspur/core/time";
import { createBugError, defineErrors, type ErrorsOf, outside, state } from "@feldspur/core/errors";

const E = defineErrors("media/export", {
  onlyContext: state(),
  nothingTimed: state(),
  projectFileInFolder: state(),
  notEnoughSpace: outside<{ missingBytes: number; forWhat: ExportSpaceNeed }>(),
  pathTooLong: outside<{ longestPath: string }>(),
});
/** Errors from this module; their texts are in `apps/desktop/src/renderer/errors/texts/`. */
export type MediaExportErrors = ErrorsOf<typeof E>;

export interface ExportOptions {
  /** Without video it is fast; useful for checking the session transcript. */
  video?: boolean;
  /** Draws time of day, bars and card texts into the video (in the app via the UI). */
  overlay?: OverlayRenderer;
  /** Progress of the running step; what `done` and `total` count depends on the step (`EXPORT_STEPS`). */
  onProgress?: (step: ExportStep, done: number, total: number) => void;
  /**
   * Files of this export with their state (issue #199), in the order they are created; the whole list on every change.
   * The copies of the originals appear as one entry `Originale/`.
   */
  onFiles?: (files: ExportFileProgress[]) => void;
  /** Position of the running montage (segment, time of day of the field day). */
  onMontagePosition?: (at: MontagePosition) => void;
  /** The pre-check is done; the first file in the target folder is about to be created. */
  onWriting?: () => void;
  /**
   * This session's last export in the same folder (#227). Whatever of its files is not created this time (such as the
   * montage video or the checksum list if they are deselected) is removed before writing, so the folder does not mix
   * two versions. Without it the same applies to all names an export with this file name could write (e.g. after a
   * cancelled export). Other files in the folder stay untouched.
   */
  previousExport?: ExportFolderState;
  /** Write every file, also those that could stay in the folder. */
  rewriteAll?: boolean;
  /** People entered as present in the field at the session, for LIESMICH and metadata. */
  presentPersons?: readonly Person[];
  /**
   * What lies in the folder now; called whenever a file is completely written or stays, so that the project file knows
   * the state of an export that ends early.
   */
  onFolderStateChange?: (exportFolderState: ExportFolderState) => void;
  /** Additionally an edit list for DaVinci Resolve (FCPXML) with stills next to it. */
  resolve?: boolean;
  /** Cache for finished video segments (one folder of its own per session). */
  cacheDir?: string;
  /** Everything in real time (default) or episodes with short cards in between. */
  montageMode?: MontageMode;
  /** Name episodes in real time too (see SessionTranscriptOptions.episodes). */
  episodes?: boolean;
  /** Audio of all running devices on top of each other (default) or only the main source. */
  audioMix?: "all" | "main";
  /** After the mix, one audio track of its own per device in the montage video (from two devices with audio). */
  deviceTracks?: boolean;
  /** Resolution and frame rate of the montage video (issue #250); also applies to edit list and viewer. */
  format?: MontageFormat;
  /**
   * Viewer (.html) next to the montage video: session transcript in sync with the video in the browser (only with
   * video).
   */
  viewer?: boolean;
  /**
   * LIESMICH.html into the folder: what it contains, how to cite, table for the methods section (issues #130, #149).
   */
  readme?: boolean;
  /** Line about the software (version, DOI) for the LIESMICH; the app provides it. */
  software?: string;
  /**
   * This session's change log as a finished CSV (issue #204); the app provides it because areas and fields are made
   * readable there. Without a value the file is omitted.
   */
  changeLog?: string;
  /** Checksum list of all files of the export as the last file (issue #204). */
  manifest?: boolean;
  /** Metadata as RO-Crate (`ro-crate-metadata.json`, issue #206), after the LIESMICH. */
  roCrate?: boolean;
  /** Dataset details, already merged from project and session (`mergeDataset`); for LIESMICH and metadata. */
  dataset?: DatasetInfo;
  /**
   * Copies of the originals to `Originale/<device>/` (issue #208), each checked against its checksum. The space is
   * checked before; if it is not enough, the export aborts before writing anything.
   */
  originals?: boolean;
  /**
   * With the originals also a copy of the project file into the folder; default: yes. The project folder (issue #209)
   * switches it off per session and puts a single copy for all sessions next to them.
   */
  projectFile?: boolean;
  /** Feldspur with version and address for the metadata; the app provides it. */
  softwareRef?: { version: string; url: string };
  /** Time of the export (ISO 8601) for the metadata; default: now. */
  exportedAt?: string;
  /**
   * Provide images ffmpeg cannot read (PDF pages) as JPEG. In the app
   * the UI draws them with pdf.js; without this help such cut-outs are missing.
   */
  renderImage?: (source: Source, ref: ImageRef) => Promise<Buffer | null>;
  /**
   * Cancel: exportSession then throws an AbortError (running ffmpeg processes are terminated).
   * Finished video segments stay in cacheDir; individual files may be missing in the export folder.
   */
  signal?: AbortSignal;
}

/**
 * What lies in the export folder from an export, as the project file remembers it: which files, and what tells the next
 * export whether it may leave them there.
 */
export type ExportFolderState = Pick<ExportRecord, "files" | "keptFileKeys" | "fileStamps">;

export interface ExportResult {
  dir: string;
  /** Names of the written files, relative to `dir`, in the order of writing. */
  files: string[];
  /** Length of the montage in ms (also without montage video). */
  durationMs: number;
  /** Montage ID of the exported state, all three blocks. */
  montageId: string;
  /** For the next export, as in `ExportFolderState`. */
  keptFileKeys: KeptFileKeys;
  fileStamps: Record<string, string>;
  /**
   * How long rendering the montage video took; null if there is none, it stayed in the folder, or a part of it came
   * from the cache. Only a whole one teaches the estimate how long this computer takes.
   */
  montageRenderDurationMs: number | null;
}

/** File name without characters that bother Windows or macOS. */
export function toSafeName(text: string): string {
  return (
    text
      .normalize("NFC")
      // eslint-disable-next-line no-control-regex -- control characters are not allowed in file names
      .replace(/[\\/:*?"<>|\u0000-\u001f]+/g, " ")
      .replace(/\s+/g, "_")
      .replace(/^[._]+/, "")
      .slice(0, 80)
      .replace(/[^._][._]*$/, (lastCharacters) => lastCharacters[0]!) || "Einsatz"
  );
}

/**
 * Document variables for MAXQDA (Variables › Import document variables): first columns document group and document
 * name, then one column per variable. The document name is the name MAXQDA assigns when importing the session
 * transcript (file name without extension); the group stays empty and can be filled in in Excel.
 */
export function getDocumentVariables(sessionTranscript: SessionTranscript, documentName: string): Cell[][] {
  const header = sessionTranscript.header;
  const placed = new Set(
    sessionTranscript.input.sources
      .filter((source) => sessionTranscript.resolvedTimeline.placements.has(source.id))
      .map((source) => source.deviceId),
  );
  const devices = sessionTranscript.input.devices
    .filter((device) => placed.has(device.id))
    .map((device) => device.label);
  // Start and end of the session, not of the video: the tail after the last event does not count.
  const first = getSessionSegments(sessionTranscript.plan)[0];
  const last = getSessionSegments(sessionTranscript.plan).at(-1);
  const vars: [string, Cell][] = [
    ["Einsatz", header.title],
    ["Datum", header.date],
    ["Ort", header.place],
    ["Zeitzone", sessionTranscript.input.session.timeZone],
    ["Forschende", header.researchers.join(", ")],
    ["Geräte", devices.join(", ")],
    ["Referenzuhr", header.reference ?? ""],
    ["Quellen", header.sources.length],
    // Only with context: that way exports without context stay character for character as before issue #108.
    ...(header.contextCount ? [["Kontextstücke", header.contextCount] as [string, Cell]] : []),
    ["Beginn", first ? toPlainTimeString(first.startPlainDateTimeMs) : ""],
    ["Ende", last ? toPlainTimeString(last.endPlainDateTimeMs) : ""],
    ["Videolänge (Min.)", Math.round(sessionTranscript.plan.durationMs / 6000) / 10],
    ["Montage", header.montageModeLabel],
    ["Montage-ID", header.montageId],
  ];
  for (const [key, value] of Object.entries(header.extra)) {
    // Custom fields must not overwrite built-in ones; MAXQDA allows at most 63 characters in the name.
    const name = (vars.some(([existing]) => existing === key) ? `${key} (Einsatz)` : key).slice(0, 63);
    if (key.trim()) vars.push([name, value]);
  }
  return [
    ["Dokumentgruppe", "Dokumentname", ...vars.map(([name]) => name)],
    ["", documentName, ...vars.map(([, value]) => value)],
  ];
}

/**
 * Common name prefix of all files of an export: “Feldtag_{date}_{title}”, with “_Episoden” when cut by episodes. Is
 * also the document name in MAXQDA (see `getDocumentVariables`).
 */
export function getBaseName(sessionTranscript: SessionTranscript): string {
  const base = `Feldtag_${sessionTranscript.header.date}_${toSafeName(sessionTranscript.header.title)}`;
  return sessionTranscript.plan.montageMode === "episodes" ? `${base}_Episoden` : base;
}

/**
 * Companion log: evidence per source (semicolon, UTF-8 with BOM for Excel). One row per source of the session, also for
 * those without a position on the timeline. Without `appliedVolumes` the volume column says “unverändert” (unchanged)
 * everywhere.
 */
export function formatProtocolCsv(
  store: ProjectStore,
  sessionTranscript: SessionTranscript,
  appliedVolumes: Map<Id, AppliedVolume | null> = new Map(),
): string {
  const { input, resolvedTimeline } = sessionTranscript;
  const devices = new Map(input.devices.map((device) => [device.id, device]));
  const persons = new Map(store.listPersons().map((person) => [person.id, person.name]));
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
  // Context (issue #108): columns of its own only if there is context.
  const withContext = sessionTranscript.context.length > 0;
  const shots = new Map(sessionTranscript.context.map((contextItem) => [contextItem.key, contextItem]));
  const getDiaryEntries = (source: Source) => {
    const imageIds = new Set([
      source.id,
      ...input.sources
        .filter((inputSource) => inputSource.mainImageId === source.id)
        .map((inputSource) => inputSource.id),
    ]);
    return input.diaryEntries.filter((diaryEntry) =>
      diaryEntry.frames.some((diaryEntryFrame) => imageIds.has(diaryEntryFrame.sourceId)),
    );
  };
  const getRole = (source: Source): string => {
    const main = source.mainImageId
      ? input.sources.find((inputSource) => inputSource.id === source.mainImageId)
      : source;
    if (!main) return "";
    if (main.kind !== "diary") return main.role === "context" ? "Kontext" : "Chronologie";
    const roles = new Set(getDiaryEntries(main).map((diaryEntry) => diaryEntry.role));
    if (roles.has("context") && roles.has("timeline")) return "Chronologie und Kontext";
    return roles.has("context") ? "Kontext" : "Chronologie";
  };
  const getContextInfo = (source: Source): { names: string; made: string } => {
    if (source.mainImageId) return { names: "", made: "" };
    const keys =
      source.kind === "diary"
        ? getDiaryEntries(source).map((diaryEntry) => `entry:${diaryEntry.id}`)
        : [`source:${source.id}`];
    const found = keys.flatMap((contextKey) => (shots.has(contextKey) ? [shots.get(contextKey)!] : []));
    const made = [
      ...new Set(
        found.map((context) =>
          context.key.startsWith("source:")
            ? source.contextMade
            : (input.diaryEntries.find((diaryEntry) => `entry:${diaryEntry.id}` === context.key)?.contextMade ?? ""),
        ),
      ),
    ].filter(Boolean);
    return {
      names: found
        .map((contextItem) => `${contextItem.position}: ${contextItem.head.replace(/^Kontext · /, "")}`)
        .join("; "),
      made: made.join("; "),
    };
  };
  const contextResting = new Map(
    sessionTranscript.resolvedTimeline.context.map((contextItem) => [
      contextItem.sourceId ?? "",
      contextItem.wouldStartPlainDateTimeMs,
    ]),
  );
  if (withContext) head.push("Rolle", "Kontext", "Kontext entstanden");
  const getSourceLabel = (id: Id | null) => (id ? (input.sources.find((source) => source.id === id)?.label ?? "") : "");
  const rows = input.sources.map((source) => {
    const placement = resolvedTimeline.placements.get(source.id);
    const device = source.deviceId ? devices.get(source.deviceId) : undefined;
    const at = placement ? sessionTranscript.plan.toMontageMs(placement.startPlainDateTimeMs, source.id) : null;
    return [
      source.label,
      source.kind,
      source.fileName,
      source.originalPath,
      source.sha256,
      device?.label ?? "",
      device?.personId ? (persons.get(device.personId) ?? "") : "",
      placement ? toPlainTimeString(placement.startPlainDateTimeMs) : "",
      placement && placement.endPlainDateTimeMs !== placement.startPlainDateTimeMs
        ? toPlainTimeString(placement.endPlainDateTimeMs)
        : "",
      placement ? `± ${formatDuration(placement.uncertaintyMs)}` : "",
      placement?.basis.detail ??
        (withContext && getRole(source) === "Kontext"
          ? `Kontext, bewusst ohne Uhrzeit${contextResting.get(source.id) != null ? ` (Lage ${toPlainTimeString(contextResting.get(source.id)!)} ruht)` : ""}`
          : "keine Zeit"),
      placement && placement.deviceCorrectionMs ? formatDuration(placement.deviceCorrectionMs, { sign: true }) : "",
      at === null ? "" : formatDuration(at),
      getSourceLabel(source.mainImageId),
      getSourceLabel(source.continuesSourceId),
      source.kind === "audio" || source.kind === "video" ? formatAppliedVolumeText(appliedVolumes.get(source.id)) : "",
      ...(withContext ? [getRole(source), getContextInfo(source).names, getContextInfo(source).made] : []),
    ];
  });
  return formatExcelCsv([head, ...rows]);
}

/** Still: raster images via ffmpeg, PDF pages via the UI (if available). */
async function getStill(
  source: Source,
  ref: ImageRef,
  work: string,
  name: string,
  options: ExportOptions,
): Promise<Still | null> {
  if (canRenderStill(source)) {
    log("export", `still ${name} from ${source.originalPath}`);
    return renderStill(source, ref, work, { name, signal: options.signal });
  }
  if (!options.renderImage) {
    log("export", `no still for ${source.originalPath} (format without preview)`);
    return null;
  }
  log("export", `still ${name} from ${source.originalPath} via the UI`);
  const data = await options.renderImage(source, ref).catch(() => null);
  const size = data && getJpegSize(data);
  if (!data || !size) log("export", `  still ${name} failed`);
  return data && size ? { data, ...size } : null;
}

/** Writes an export file and records it in the log. */
async function writeOut(path: string, data: string | Uint8Array, what: string): Promise<void> {
  await writeFile(path, data, typeof data === "string" ? "utf8" : undefined);
  log(
    "export",
    `writes ${what} ${path} (${logSize(typeof data === "string" ? Buffer.byteLength(data) : data.byteLength)})`,
  );
}

/** Path of an export file in the target folder; aborts if a name would lead out of the folder after all. */
function getOutPath(outDir: string, name: string): string {
  const dir = resolve(outDir);
  const path = resolve(dir, name);
  if (!path.startsWith(dir + sep)) throw createBugError("media/export", `Invalid file name for the export: ${name}`);
  return path;
}

/**
 * Export a session (`FieldSession`) to `outDir`. Procedure: compute the session transcript, check the target folder (up
 * to here nothing is written; errors carry a code from `write-check.ts` or `originals-copy.ts`), remove leftovers of
 * earlier exports, stills, loudness, montage video, then the documents; LIESMICH and checksum list last. Intermediate
 * files live in a folder of their own in the temp directory, which disappears again at the end.
 */
/**
 * Name of the project file copy in the export folder: the project name with extension `.feldspur`. It contains paths of
 * one's own computer; when opened, “Originale suchen” (find originals) finds the copies under `Originale/` by their
 * checksum.
 */
export function getProjectFileName(store: ProjectStore): string {
  return `${toSafeName(store.getMeta("name") || "Projekt")}.feldspur`;
}

export async function exportSession(
  store: ProjectStore,
  sessionId: Id,
  outDir: string,
  options: ExportOptions = {},
): Promise<ExportResult> {
  const { signal } = options;
  signal?.throwIfAborted();
  const sessionTranscript = createSessionTranscript(store, sessionId, {
    montageMode: options.montageMode,
    episodes: options.episodes,
  });
  if (sessionTranscript.plan.durationMs <= 0)
    throw sessionTranscript.context.length ? E.onlyContext() : E.nothingTimed();
  const base = getBaseName(sessionTranscript);
  // planned: what this export writes. possible: what an export with other settings would have written here.
  // leftover: what of it (or of the last export) is not created this time and is therefore removed.
  // Copies of the originals (issue #208): all sources of the session, as in the companion log.
  const copies = options.originals
    ? planOriginals(sessionTranscript.input.sources, sessionTranscript.input.devices)
    : [];
  // With the originals also the project file (Zuri 27.11.2026): raw material and working state then lie together.
  const project = options.originals && options.projectFile !== false ? getProjectFileName(store) : null;
  const planned = [
    ...copies.map((copy) => copy.path),
    ...(options.video !== false ? [`${base}.mp4`] : []),
    ...(options.video !== false && options.viewer ? [`${base}.html`] : []),
    ...(options.resolve ? [`${base}_Resolve.fcpxml`] : []),
    `${base}.docx`,
    `${base}_Variablen.xlsx`,
    `${base}_Begleitprotokoll.csv`,
    ...(options.changeLog !== undefined ? [`${base}_Aenderungsprotokoll.csv`] : []),
    ...(project ? [project] : []),
    ...(options.readme ? [README_NAME] : []),
    ...(options.roCrate ? [RO_CRATE_NAME] : []),
    ...(options.manifest ? [MANIFEST_NAME] : []),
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
  const previousFiles = options.previousExport?.files ?? [];
  const leftover = [...new Set([...previousFiles, ...possible])].filter(
    (file) => !plannedSet.has(file),
  );
  const started = performance.now();
  log(
    "export",
    `starts ${base} to ${outDir} (montage video ${options.video !== false ? "yes" : "no"}, viewer ${options.viewer ? "yes" : "no"}, originals ${options.originals ? `yes (${copies.length})` : "no"}, LIESMICH ${options.readme ? "yes" : "no"}, metadata ${options.roCrate ? "yes" : "no"}, change log ${options.changeLog !== undefined ? "yes" : "no"}, checksums ${options.manifest ? "yes" : "no"}, edit list ${options.resolve ? "yes" : "no"}, ${sessionTranscript.entries.length} entries, ${formatDuration(sessionTranscript.plan.durationMs)})`,
  );
  try {
    await mkdir(outDir, { recursive: true });
    // Report locked or read-only files (e.g. still open in Word) right away, not only after the video.
    await ensureWritable([...planned, ...leftover].map((name) => getOutPath(outDir, name)));
    // The open project file itself lies in the folder and would have the same name as its copy: say so before the long
    // work.
    if (project && resolve(getOutPath(outDir, project)) === resolve(store.path)) throw E.projectFileInFolder();
    if (copies.length) {
      // Space only for copies that are not already there from the last export.
      const previous = new Set(previousFiles);
      const needed = copies
        .filter((copy) => !(previous.has(copy.path) && existsSync(getOutPath(outDir, copy.path))))
        .reduce((byteSum, copy) => byteSum + copy.source.sizeBytes, 0);
      await ensureSpace(outDir, needed);
    }
  } catch (error) {
    // Nothing written yet; an earlier export in the same folder is intact.
    const friendly = toFriendlyWriteError(error, outDir);
    log("export", `pre-check failed: ${friendly instanceof Error ? friendly.message : String(friendly)}`);
    throw friendly;
  }
  options.onWriting?.();
  // List of files in the order in which they are created below (issue #199).
  const order = [
    ...(copies.length ? [`${ORIGINALS_DIR}/`] : []),
    ...(options.video !== false ? [`${base}.mp4`] : []),
    ...(options.resolve ? [`${base}_Resolve.fcpxml`] : []),
    `${base}.docx`,
    ...(options.video !== false && options.viewer ? [`${base}.html`] : []),
    `${base}_Variablen.xlsx`,
    `${base}_Begleitprotokoll.csv`,
    ...(options.changeLog !== undefined ? [`${base}_Aenderungsprotokoll.csv`] : []),
    ...(project ? [project] : []),
    ...(options.readme ? [README_NAME] : []),
    ...(options.roCrate ? [RO_CRATE_NAME] : []),
    ...(options.manifest ? [MANIFEST_NAME] : []),
  ];
  const files: string[] = [];
  const fileState = new Map<string, ExportFileState>(order.map((file) => [file, "pending"]));
  const reportFiles = () => {
    options.onFiles?.(
      order.map((file) => {
        const kind = getExportFileKind(file);
        if (!kind) throw createBugError("media/export", `File of unknown kind in the export: ${file}`);
        return { kind, name: file, state: fileState.get(file)! };
      }),
    );
  };
  const setFileState = (name: string, state: ExportFileState) => {
    if (!fileState.has(name)) return;
    fileState.set(name, state);
    reportFiles();
  };
  reportFiles();
  // Written: into the result list and reported as finished. From the session transcript on, the files are created one
  // after the other without intermediate steps; there the next pending one is now in progress. Before that (originals,
  // stills, levels, montage video) the steps themselves set what is being created.
  let inSequence = false;
  const markFileWritten = (name: string) => {
    if (!fileState.has(name)) log("export", `file missing from the progress list: ${name}`);
    files.push(name);
    setFileState(name, "done");
    const next = inSequence ? order.find((file) => fileState.get(file) === "pending") : undefined;
    if (next) setFileState(next, "active");
  };
  const work = await mkdtemp(join(tmpdir(), "feldspur-export-"));
  log("export", `target folder writable; working folder ${work}`);
  try {
    // What lies in the folder can itself be an original (project opened from the export folder, copies linked as
    // originals): the export never removes such files, even if they do not belong to it this time.
    const originals = new Set(sessionTranscript.input.sources.map((source) => resolve(source.originalPath)));
    for (const fileName of leftover) {
      const path = getOutPath(outDir, fileName);
      if (!existsSync(path)) continue;
      if (originals.has(resolve(path))) {
        log("export", `stays because it is the original of a source: ${fileName}`);
        continue;
      }
      if (resolve(path) === resolve(store.path)) {
        log("export", `stays because it is the open project file: ${fileName}`);
        continue;
      }
      await rm(path, { force: true });
      log("export", `removes ${fileName} from an earlier export (not included this time)`);
    }
    if (previousFiles.some((previousFile) => previousFile.startsWith(`${ORIGINALS_DIR}/`)))
      await pruneOriginalsDir(outDir);
    // Originals first: that takes longest, and LIESMICH, metadata and checksum list must know the copies.
    let copied: CopyResult = { files: [], kept: [], missing: [] };
    if (copies.length) {
      for (const copiedFile of copies) getOutPath(outDir, copiedFile.path);
      setFileState(`${ORIGINALS_DIR}/`, "active");
      copied = await copyOriginals(outDir, copies, {
        previousFiles,
        signal,
        onProgress: (done, total) => options.onProgress?.("originalsCopy", done, total),
      });
      // “Unverändert übernommen” (kept unchanged) only if copies really lie there and none was newly copied.
      const allKept = copied.files.length > 0 && copied.kept.length === copied.files.length;
      setFileState(`${ORIGINALS_DIR}/`, allKept ? "kept" : "done");
    }
    const sources = new Map(sessionTranscript.input.sources.map((source) => [source.id, source]));
    const withImages = sessionTranscript.entries.filter((entry) => entry.images.length);
    const stills = new Map<SessionTranscriptEntry, (Still | null)[]>();
    let stillCount = 0;
    for (const [index, entry] of withImages.entries()) {
      signal?.throwIfAborted();
      options.onProgress?.("stills", index, withImages.length);
      const list: (Still | null)[] = [];
      for (const ref of entry.images) {
        const source = sources.get(ref.sourceId);
        list.push(source ? await getStill(source, ref, work, `still-${++stillCount}`, options) : null);
      }
      stills.set(entry, list);
    }
    const contextStills = new Map<SessionTranscriptContext, (Still | null)[]>();
    for (const context of sessionTranscript.context) {
      signal?.throwIfAborted();
      const list: (Still | null)[] = [];
      for (const ref of context.images) {
        const imageSource = sources.get(ref.sourceId);
        list.push(imageSource ? await getStill(imageSource, ref, work, `still-${++stillCount}`, options) : null);
      }
      contextStills.set(context, list);
    }

    files.push(...copied.files);
    const media = `${base}.mp4`;
    // Re-measure levels only for the montage video (decodes whole files); without video what has already been measured
    // applies.
    // The app already measures before the stills (`apps/desktop/src/main/export.ts`); only what was not readable then
    // remains here. The step is then reported a second time; the UI holds the progress.
    const appliedVolumes = await getSessionAppliedVolumes(store, sessionId, {
      measureMissing: options.video !== false,
      signal,
      onProgress: (done, total) => options.onProgress?.("volumeLevelMeasurement", done, total),
    });
    let montage: MontageResult | null = null;
    if (options.video !== false) {
      setFileState(media, "active");
      montage = await renderMontage(sessionTranscript, getOutPath(outDir, media), {
        workDir: work,
        overlay: options.overlay,
        cacheDir: options.cacheDir,
        audioMix: options.audioMix,
        deviceTracks: options.deviceTracks,
        format: options.format,
        appliedVolumes,
        signal,
        onProgress: (done, total) => options.onProgress?.("montageVideo", done, total),
        onPosition: options.onMontagePosition,
      });
      markFileWritten(media);
    }

    if (options.resolve) {
      setFileState(`${base}_Resolve.fcpxml`, "active");
      const format = options.format ?? DEFAULT_FORMAT;
      const xml = createMontageFcpxml(sessionTranscript, planShots(sessionTranscript, format.fps), {
        projectName: base,
        audioMix: options.audioMix,
        format,
      });
      await writeOut(getOutPath(outDir, `${base}_Resolve.fcpxml`), xml, "edit list");
      markFileWritten(`${base}_Resolve.fcpxml`);
    }

    signal?.throwIfAborted();
    options.onProgress?.("sessionTranscript", 0, 1);
    setFileState(`${base}.docx`, "active");
    inSequence = true;
    const docx = await createSessionTranscriptDocx(sessionTranscript, { mediaFileName: media, stills, contextStills });
    await writeOut(getOutPath(outDir, `${base}.docx`), docx, "session transcript");
    markFileWritten(`${base}.docx`);
    if (montage && options.viewer) {
      options.onProgress?.("viewer", 0, 1);
      const html = formatSessionTranscriptHtml(sessionTranscript, {
        mediaFileName: media,
        stills,
        contextStills,
        audioTracks: montage.audioTracks,
        fps: options.format?.fps,
        // Waveform of the device tracks from the audio analysis; without analysis the recording stays a plain bar.
        envelopes: new Map(
          store
            .listAudioAnalyses(sessionId)
            .map((analysis) => [analysis.sourceId, unpackEnvelope(analysis.envelope, analysis.envelopeRate)]),
        ),
      });
      await writeOut(getOutPath(outDir, `${base}.html`), html, "viewer");
      markFileWritten(`${base}.html`);
    }
    await writeOut(
      getOutPath(outDir, `${base}_Variablen.xlsx`),
      createXlsx(getDocumentVariables(sessionTranscript, base), "Dokumentvariablen"),
      "document variables",
    );
    markFileWritten(`${base}_Variablen.xlsx`);
    await writeOut(
      getOutPath(outDir, `${base}_Begleitprotokoll.csv`),
      formatProtocolCsv(store, sessionTranscript, appliedVolumes),
      "companion log",
    );
    markFileWritten(`${base}_Begleitprotokoll.csv`);
    if (options.changeLog !== undefined) {
      await writeOut(getOutPath(outDir, `${base}_Aenderungsprotokoll.csv`), options.changeLog, "change log");
      markFileWritten(`${base}_Aenderungsprotokoll.csv`);
    }
    if (project) {
      // A self-consistent copy, also while the project is open (VACUUM INTO), with the state at export.
      store.backupTo(getOutPath(outDir, project));
      log("export", `project file copied: ${project}`);
      markFileWritten(project);
    }
    // LIESMICH and metadata describe the same export from one data object (issue #206). Both come after all content, so
    // they name every file of the export, including themselves and the checksum list.
    const copyOf = new Map(
      copies.filter((copy) => copied.files.includes(copy.path)).map((copy) => [copy.source.id, copy.path] as const),
    );
    const description = getExportDescription(sessionTranscript, {
      copies: copyOf,
      dataset: options.dataset,
      persons: store.listPersons(),
      files: [...files, ...(options.readme ? [README_NAME] : []), ...(options.manifest ? [MANIFEST_NAME] : [])],
      format: options.format,
    });
    if (options.readme) {
      const html = exportReadmeHtml(sessionTranscript, {
        files: [
          ...files,
          README_NAME,
          ...(options.roCrate ? [RO_CRATE_NAME] : []),
          ...(options.manifest ? [MANIFEST_NAME] : []),
        ],
        video: options.video !== false,
        format: options.format,
        software: options.software,
        description,
        missingOriginals: copied.missing.map((source) => source.label),
      });
      await writeOut(getOutPath(outDir, README_NAME), html, "LIESMICH (readme)");
      markFileWritten(README_NAME);
    }
    if (options.roCrate) {
      // Sizes of the files already written; the checksum list is only created afterwards and appears without a size.
      const sizes = new Map<string, number>();
      for (const fileName of files) sizes.set(fileName, (await stat(getOutPath(outDir, fileName))).size);
      const json = createRoCrateJson(description, {
        exportedAt: options.exportedAt ?? getNowIso(),
        sizes,
        software: options.softwareRef,
      });
      await writeOut(getOutPath(outDir, RO_CRATE_NAME), json, "metadata");
      markFileWritten(RO_CRATE_NAME);
    }
    if (options.manifest) {
      // At the very end: checksums of all other files, in sha256sum format (checkable with `sha256sum -c`).
      const lines: string[] = [];
      // Copies of the originals were already checked against their checksum while copying: do not read them a second
      // time.
      const known = new Map(copies.map((copy) => [copy.path, copy.source.sha256]));
      for (const [index, fileName] of files.entries()) {
        options.onProgress?.("checksumList", index, files.length);
        lines.push(
          `${known.get(fileName) ?? (await computeFileSha256(getOutPath(outDir, fileName), { signal }))}  ${fileName}`,
        );
      }
      await writeOut(getOutPath(outDir, MANIFEST_NAME), lines.join("\n") + "\n", "checksum list");
      markFileWritten(MANIFEST_NAME);
    }
    options.onProgress?.("finished", 1, 1);
    log("export", `done after ${logSince(started)}: ${files.join(", ")}`);
    return {
      dir: outDir,
      files,
      durationMs: sessionTranscript.plan.durationMs,
      montageId: sessionTranscript.header.montageId,
      keptFileKeys: { montageVideo: null, documentVariables: null, companionLog: null },
      fileStamps: {},
      montageRenderDurationMs: montage?.renderDurationMs ?? null,
    };
  } catch (exportError) {
    log(
      "export",
      `cancelled after ${logSince(started)}: ${exportError instanceof Error ? exportError.message : String(exportError)}`,
    );
    throw toFriendlyWriteErrorIn(exportError, outDir);
  } finally {
    // After a cancellation ffmpeg on Windows briefly keeps files in the working folder open (EBUSY). Try several times;
    // if cleanup still fails, the folder stays in the temp directory rather than masking the actual error or
    // cancellation.
    await rm(work, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 }).then(
      () => log("export", `working folder removed`),
      (error: unknown) =>
        log("export", `working folder stays (${error instanceof Error ? error.message : String(error)})`),
    );
  }
}
