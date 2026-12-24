/**
 * The companion log of an export (.csv, = „Begleitprotokoll“): one row per source with where its time comes from, for
 * the evidence. Pure text; `export-writers.ts` writes it, `export-keep.ts` builds the key of the file from it,
 * `export-state.ts` hashes it.
 */
import {
  toPlainTimeString,
  type AppliedVolume,
  type DiaryEntry,
  type Id,
  type ProjectStore,
  type Source,
  type SourceKind,
} from "@feldspur/core";
import { formatAppliedVolumeText } from "./analyze.ts";
import { formatExcelCsv } from "./csv.ts";
import type { FileState } from "./integrity.ts";
import { getOpenPointTexts } from "./open-points.ts";
import { formatHms } from "./methods-table.ts";
import { formatShortOriginalPath } from "./original-path.ts";
import type { SessionTranscript } from "./session-transcript.ts";

/** The kind of one file, in words; the methods section (`methods-table.ts`) names the kinds of many. */
const KIND_NAMES = {
  audio: "Audio",
  video: "Video",
  photo: "Foto",
  diary: "Tagebuch",
  note: "Notiz",
  gps: "GPS",
  other: "Sonstiges",
} as const satisfies Record<SourceKind, string>;

/** What became of an original since collecting, in words. */
const ORIGINAL_STATE_TEXTS = {
  ok: "unverändert",
  unchecked: "vorhanden, nicht geprüft",
  changed: "geändert",
  missing: "fehlt",
  unreadable: "nicht lesbar",
} as const satisfies Record<FileState, string>;

/** What the companion log says beyond the session itself. */
export interface CompanionLogDetails {
  /** What is done to the sound of each recording; without it the column says “unverändert” (unchanged) everywhere. */
  appliedVolumes?: ReadonlyMap<Id, AppliedVolume | null>;
  /** The originals as the check before the export found them; without it the column stays empty. */
  originalStates?: ReadonlyMap<Id, FileState>;
}

/** Columns that say how the session stood at the export, not where a file comes from. */
const EXPORT_STATE_COLUMNS = { originalState: "Original bei der Ausgabe", openPoints: "Offene Punkte" } as const;

/** The columns every companion log has, in their order. */
const COLUMN_NAMES = [
  "Kurzzeichen",
  "Art",
  "Datei",
  "Originalpfad (letzter Ordner und Datei)",
  "SHA-256",
  EXPORT_STATE_COLUMNS.originalState,
  "Gerät",
  "Person",
  "Beginn (Uhrzeit)",
  "Ende (Uhrzeit)",
  "Unsicherheit (h:mm:ss)",
  "Zeit stammt aus",
  "Uhrkorrektur (h:mm:ss)",
  EXPORT_STATE_COLUMNS.openPoints,
  "Im Montagevideo ab (h:mm:ss)",
  "Teil von",
  "setzt fort",
  "Lautstärke im Montagevideo",
];

/** What every companion log begins with, by which Feldspur recognizes one in a folder. */
export const COMPANION_LOG_START = COLUMN_NAMES.slice(0, 3).join(";");

/** The columns on context (issue #108), only if the session has some. */
const CONTEXT_COLUMN_NAMES = ["Rolle", "Kontext", "Kontext entstanden"];

/** The diary entries with a frame on a scan or on one of its further images. */
function getDiaryEntriesOf(source: Source, { input }: SessionTranscript): DiaryEntry[] {
  const furtherImages = input.sources.filter((inputSource) => inputSource.mainImageId === source.id);
  const imageIds = new Set([source, ...furtherImages].map((image) => image.id));
  return input.diaryEntries.filter((diaryEntry) =>
    diaryEntry.frames.some((diaryEntryFrame) => imageIds.has(diaryEntryFrame.sourceId)),
  );
}

/** Whether a source belongs to the chronology or to the context; a scan as its entries do, a further image as its main image. */
function formatSourceRole(source: Source, sessionTranscript: SessionTranscript): string {
  const { sources } = sessionTranscript.input;
  const mainSource = source.mainImageId ? sources.find(({ id }) => id === source.mainImageId) : source;
  if (!mainSource) return "";
  if (mainSource.kind !== "diary") return mainSource.role === "context" ? "Kontext" : "Chronologie";
  const roles = new Set(getDiaryEntriesOf(mainSource, sessionTranscript).map((diaryEntry) => diaryEntry.role));
  if (roles.has("context") && roles.has("timeline")) return "Chronologie und Kontext";
  return roles.has("context") ? "Kontext" : "Chronologie";
}

/** The cells of the context columns: the role, which items of the context a source belongs to, and when they were made. */
function getContextCells(source: Source, sessionTranscript: SessionTranscript): string[] {
  const role = formatSourceRole(source, sessionTranscript);
  if (source.mainImageId) return [role, "", ""];
  const diaryEntryByKey = new Map(
    source.kind === "diary"
      ? getDiaryEntriesOf(source, sessionTranscript).map((diaryEntry) => [`entry:${diaryEntry.id}`, diaryEntry])
      : [],
  );
  const contextItemKeys = source.kind === "diary" ? [...diaryEntryByKey.keys()] : [`source:${source.id}`];
  const contextItems = contextItemKeys.flatMap(
    (contextItemKey) => sessionTranscript.context.find(({ key }) => key === contextItemKey) ?? [],
  );
  const names = contextItems.map(({ position, head }) => `${position}: ${head.replace(/^Kontext · /, "")}`);
  const whenMade = contextItems.map(({ key }) => (diaryEntryByKey.get(key) ?? source).contextMade);
  return [role, names.join("; "), [...new Set(whenMade)].filter(Boolean).join("; ")];
}

/** Where the time of a source comes from; without a time, that it is context on purpose or that there is none. */
function formatTimeOrigin(source: Source, sessionTranscript: SessionTranscript): string {
  const { resolvedTimeline, context } = sessionTranscript;
  const placement = resolvedTimeline.placements.get(source.id);
  if (placement) return placement.basis.detail;
  if (context.length === 0 || formatSourceRole(source, sessionTranscript) !== "Kontext") return "keine Zeit";
  const restingPlainDateTimeMs = resolvedTimeline.context.findLast(
    ({ sourceId }) => sourceId === source.id,
  )?.wouldStartPlainDateTimeMs;
  const restingPlace =
    restingPlainDateTimeMs != null ? ` (Lage ${toPlainTimeString(restingPlainDateTimeMs)} ruht)` : "";
  return `Kontext, bewusst ohne Uhrzeit${restingPlace}`;
}

/** “um +0:02:47”, as the table for the methods section says it. It begins with a word: “+…” would be a formula to Excel. */
const formatDeviceCorrection = (deviceCorrectionMs: number): string =>
  `um ${deviceCorrectionMs < 0 ? "−" : "+"}${formatHms(Math.abs(deviceCorrectionMs))}`;

/** The companion log as a table: a header row, then one row per source in the order of `input.sources`. */
function getCompanionLogTable(
  store: ProjectStore,
  sessionTranscript: SessionTranscript,
  { appliedVolumes = new Map(), originalStates = new Map() }: CompanionLogDetails = {},
): string[][] {
  const { input, resolvedTimeline, plan } = sessionTranscript;
  const hasContext = sessionTranscript.context.length > 0;
  const devices = new Map(input.devices.map((device) => [device.id, device]));
  const personNames = new Map(store.listPersons().map((person) => [person.id, person.name]));
  const sourceLabels = new Map(input.sources.map((source) => [source.id, source.label]));
  const openPointTexts = getOpenPointTexts(store, sessionTranscript);
  const rows = input.sources.map((source) => {
    const originalState = originalStates.get(source.id);
    const placement = resolvedTimeline.placements.get(source.id);
    const device = source.deviceId ? devices.get(source.deviceId) : undefined;
    const montageStartMs = placement ? plan.toMontageMs(placement.startPlainDateTimeMs, source.id) : null;
    return [
      source.label,
      KIND_NAMES[source.kind],
      source.fileName,
      formatShortOriginalPath(source.originalPath),
      source.sha256,
      originalState ? ORIGINAL_STATE_TEXTS[originalState] : "",
      device?.label ?? "",
      device?.personId ? (personNames.get(device.personId) ?? "") : "",
      placement ? toPlainTimeString(placement.startPlainDateTimeMs) : "",
      placement && placement.endPlainDateTimeMs !== placement.startPlainDateTimeMs
        ? toPlainTimeString(placement.endPlainDateTimeMs)
        : "",
      placement ? `± ${formatHms(placement.uncertaintyMs)}` : "",
      formatTimeOrigin(source, sessionTranscript),
      placement && placement.deviceCorrectionMs ? formatDeviceCorrection(placement.deviceCorrectionMs) : "",
      openPointTexts.get(source.id) ?? "",
      montageStartMs === null ? "" : formatHms(montageStartMs),
      source.mainImageId ? (sourceLabels.get(source.mainImageId) ?? "") : "",
      source.continuesSourceId ? (sourceLabels.get(source.continuesSourceId) ?? "") : "",
      source.kind === "audio" || source.kind === "video" ? formatAppliedVolumeText(appliedVolumes.get(source.id)) : "",
      ...(hasContext ? getContextCells(source, sessionTranscript) : []),
    ];
  });
  return [[...COLUMN_NAMES, ...(hasContext ? CONTEXT_COLUMN_NAMES : [])], ...rows];
}

/**
 * Companion log: evidence per source (semicolon, UTF-8 with BOM for Excel). One row per source of the session, also for
 * those without a position on the timeline.
 */
export const formatCompanionLogCsv = (
  store: ProjectStore,
  sessionTranscript: SessionTranscript,
  details?: CompanionLogDetails,
): string => formatExcelCsv(getCompanionLogTable(store, sessionTranscript, details));

/**
 * The companion log as it goes into the fingerprint (`export-state.ts`): with the kinds as they are stored and without
 * the columns on the state at the export, so that the fingerprint of a session stays what it was before they came. The
 * fingerprint takes in the open points and the originals on its own.
 */
export function formatCompanionLogForFingerprint(store: ProjectStore, sessionTranscript: SessionTranscript): string {
  const [head = [], ...rows] = getCompanionLogTable(store, sessionTranscript);
  const stateColumnNames: readonly string[] = Object.values(EXPORT_STATE_COLUMNS);
  const kindColumnIndex = head.indexOf("Art");
  const withStoredKinds = rows.map((row, rowIndex) =>
    row.with(kindColumnIndex, sessionTranscript.input.sources[rowIndex]!.kind),
  );
  return formatExcelCsv(
    [head, ...withStoredKinds].map((row) =>
      row.filter((_cell, columnIndex) => !stateColumnNames.includes(head[columnIndex]!)),
    ),
  );
}
