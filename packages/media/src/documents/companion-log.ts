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
  type MontagePlan,
  type Placement,
  type ProjectStore,
  type Source,
  type SourceKind,
} from "@feldspur/core";
import { formatAppliedVolumeText } from "../analysis/analyze.ts";
import { formatExcelCsv } from "./csv.ts";
import type { FileState } from "../import/integrity.ts";
import { getOpenWorkTexts } from "../open-work.ts";
import { formatHms } from "./methods-table.ts";
import { formatShortOriginalPath } from "../import/original-path.ts";
import { findMontageOmission, getClampedMontageMs } from "../montage/recording-in-montage.ts";
import type { SessionTranscript } from "./session-transcript.ts";

/** What the companion log says beyond the session itself. */
export interface CompanionLogDetails {
  /** What is done to the sound of each recording; without it the column says “unverändert” (unchanged) everywhere. */
  appliedVolumes?: ReadonlyMap<Id, AppliedVolume | null>;
  /** The originals as the check before the export found them; without it the column stays empty. */
  originalStates?: ReadonlyMap<Id, FileState>;
}

/** The kind of one file, in words; the methods section (`methods-table.ts`) names the kinds of many. */
const SOURCE_KIND_NAMES = {
  audio: "Ton",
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

/** The columns every companion log has, in their order. */
const COLUMN_NAMES = [
  "Kurzzeichen",
  "Art",
  "Datei",
  "Originalpfad (letzter Ordner und Datei)",
  "SHA-256",
  "Original bei der Ausgabe",
  "Gerät",
  "Person",
  "Beginn (Uhrzeit)",
  "Ende (Uhrzeit)",
  "Unsicherheit (h:mm:ss)",
  "Zeit stammt aus",
  "Uhrkorrektur (h:mm:ss)",
  "Offene Punkte",
  "Im Montagevideo ab (h:mm:ss)",
  "Teil von",
  "setzt fort",
  "Lautstärke im Montagevideo",
];

/** What every companion log begins with, by which Feldspur recognizes one in a folder. */
export const COMPANION_LOG_START = COLUMN_NAMES.slice(0, 3).join(";");

/** The columns on context (issue #108), only if the session has some. */
const CONTEXT_COLUMN_NAMES = ["Rolle", "Kontext", "Kontext entstanden"];

/**
 * Companion log: evidence per source (semicolon, UTF-8 with BOM for Excel). One row per source of the session, also for
 * those without a position on the timeline.
 */
export function formatCompanionLogCsv(
  store: ProjectStore,
  sessionTranscript: SessionTranscript,
  details?: CompanionLogDetails,
): string {
  return formatExcelCsv(getCompanionLogTable(store, sessionTranscript, details));
}

/** The companion log as a table: a header row, then one row per source in the order of `input.sources`. */
function getCompanionLogTable(
  store: ProjectStore,
  sessionTranscript: SessionTranscript,
  { appliedVolumes = new Map(), originalStates = new Map() }: CompanionLogDetails = {},
): string[][] {
  const { timelineInput, resolvedTimeline, plan } = sessionTranscript;
  const hasContext = sessionTranscript.context.length > 0;
  const devices = new Map(timelineInput.devices.map((device) => [device.id, device]));
  const personNames = new Map(store.listPersons().map((person) => [person.id, person.name]));
  const sourceLabels = new Map(timelineInput.sources.map((source) => [source.id, source.label]));
  const openWorkTexts = getOpenWorkTexts(store, sessionTranscript);
  const rows = timelineInput.sources.map((source) => {
    const originalState = originalStates.get(source.id);
    const placement = resolvedTimeline.placements.get(source.id);
    const device = source.deviceId ? devices.get(source.deviceId) : undefined;
    return [
      source.label,
      SOURCE_KIND_NAMES[source.sourceKind],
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
      openWorkTexts.get(source.id) ?? "",
      placement ? formatMontageStart(source, placement, plan) : "",
      source.mainImageId ? (sourceLabels.get(source.mainImageId) ?? "") : "",
      source.continuesSourceId ? (sourceLabels.get(source.continuesSourceId) ?? "") : "",
      source.sourceKind === "audio" || source.sourceKind === "video"
        ? formatAppliedVolumeText(appliedVolumes.get(source.id))
        : "",
      ...(hasContext ? getContextCells(source, sessionTranscript) : []),
    ];
  });
  return [[...COLUMN_NAMES, ...(hasContext ? CONTEXT_COLUMN_NAMES : [])], ...rows];
}

/**
 * The cells of the context columns: the role, which items of the context a source belongs to, and when they were made.
 */
function getContextCells(source: Source, sessionTranscript: SessionTranscript): string[] {
  const role = formatSourceRole(source, sessionTranscript);
  if (source.mainImageId) return [role, "", ""];
  const diaryEntryByKey = new Map(
    source.sourceKind === "diary"
      ? getDiaryEntriesOf(source, sessionTranscript).map((diaryEntry) => [`entry:${diaryEntry.id}`, diaryEntry])
      : [],
  );
  const contextItemKeys = source.sourceKind === "diary" ? [...diaryEntryByKey.keys()] : [`source:${source.id}`];
  const contextItems = contextItemKeys.flatMap(
    (contextItemKey) => sessionTranscript.context.find(({ key }) => key === contextItemKey) ?? [],
  );
  const names = contextItems.map(
    ({ contextPosition, head }) => `${contextPosition}: ${head.replace(/^Kontext · /, "")}`,
  );
  const whenMade = contextItems.map(({ key }) => (diaryEntryByKey.get(key) ?? source).contextMade);
  return [role, names.join("; "), [...new Set(whenMade)].filter(Boolean).join("; ")];
}

/** The diary entries with a frame on a scan or on one of its further images. */
function getDiaryEntriesOf(source: Source, { timelineInput }: SessionTranscript): DiaryEntry[] {
  const furtherImages = timelineInput.sources.filter((inputSource) => inputSource.mainImageId === source.id);
  const imageIds = new Set([source, ...furtherImages].map((image) => image.id));
  return timelineInput.diaryEntries.filter((diaryEntry) =>
    diaryEntry.frames.some((diaryEntryFrame) => imageIds.has(diaryEntryFrame.sourceId)),
  );
}

/**
 * Whether a source belongs to the chronology or to the context; a scan as its entries do, a further image as its main
 * image.
 */
function formatSourceRole(source: Source, sessionTranscript: SessionTranscript): string {
  const { sources } = sessionTranscript.timelineInput;
  const mainSource = source.mainImageId ? sources.find(({ id }) => id === source.mainImageId) : source;
  if (!mainSource) return "";
  if (mainSource.sourceKind !== "diary") return mainSource.role === "context" ? "Kontext" : "Chronologie";
  const roles = new Set(getDiaryEntriesOf(mainSource, sessionTranscript).map((diaryEntry) => diaryEntry.role));
  if (roles.has("context") && roles.has("timeline")) return "Chronologie und Kontext";
  return roles.has("context") ? "Kontext" : "Chronologie";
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

/** From where on a source is in the montage video; of a recording that is not, that it is left out. */
function formatMontageStart(source: Source, placement: Placement, plan: MontagePlan): string {
  const isRecording = source.sourceKind === "audio" || source.sourceKind === "video";
  const montageOmission = isRecording ? findMontageOmission(plan, placement) : null;
  if (montageOmission === "endsBeforeMontage" || montageOmission === "beginsAfterMontage")
    return "nicht enthalten, Grund im Einsatztranskript";
  const montageMs = isRecording
    ? getClampedMontageMs(plan, placement.startPlainDateTimeMs)
    : plan.toMontageMs(placement.startPlainDateTimeMs, source.id);
  return montageMs === null ? "" : formatHms(montageMs);
}

/**
 * “um +0:02:47”, as the table for the methods section says it. It begins with a word: “+…” would be a formula to Excel.
 */
function formatDeviceCorrection(deviceCorrectionMs: number): string {
  return `um ${deviceCorrectionMs < 0 ? "−" : "+"}${formatHms(Math.abs(deviceCorrectionMs))}`;
}
