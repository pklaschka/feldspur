/**
 * The two tables of an export for MAXQDA and for the evidence: document variables (.xlsx) and companion log (.csv).
 * Pure text and cells; `export-writers.ts` writes them, `export-keep.ts` builds the keys from them, `export-state.ts`
 * hashes them.
 */
import {
  formatDuration,
  getSessionSegments,
  toPlainTimeString,
  type AppliedVolume,
  type Id,
  type ProjectStore,
  type Source,
  type SourceKind,
} from "@feldspur/core";
import { formatAppliedVolumeText } from "./analyze.ts";
import { formatExcelCsv } from "./csv.ts";
import type { FileState } from "./integrity.ts";
import { getOpenPointTexts } from "./open-points.ts";
import type { SessionTranscript } from "./session-transcript.ts";
import type { Cell } from "./xlsx.ts";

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

/**
 * Companion log: evidence per source (semicolon, UTF-8 with BOM for Excel). One row per source of the session, also for
 * those without a position on the timeline.
 */
export function formatProtocolCsv(
  store: ProjectStore,
  sessionTranscript: SessionTranscript,
  { appliedVolumes = new Map(), originalStates = new Map() }: CompanionLogDetails = {},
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
    "Original bei der Ausgabe",
    "Gerät",
    "Person",
    "Beginn (Uhrzeit)",
    "Ende (Uhrzeit)",
    "Unsicherheit",
    "Zeit stammt aus",
    "Uhrkorrektur",
    "Offene Punkte",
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
  const openPointTexts = getOpenPointTexts(store, sessionTranscript);
  const rows = input.sources.map((source) => {
    const originalState = originalStates.get(source.id);
    const placement = resolvedTimeline.placements.get(source.id);
    const device = source.deviceId ? devices.get(source.deviceId) : undefined;
    const at = placement ? sessionTranscript.plan.toMontageMs(placement.startPlainDateTimeMs, source.id) : null;
    return [
      source.label,
      KIND_NAMES[source.kind],
      source.fileName,
      source.originalPath,
      source.sha256,
      originalState ? ORIGINAL_STATE_TEXTS[originalState] : "",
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
      openPointTexts.get(source.id) ?? "",
      at === null ? "" : formatDuration(at),
      getSourceLabel(source.mainImageId),
      getSourceLabel(source.continuesSourceId),
      source.kind === "audio" || source.kind === "video" ? formatAppliedVolumeText(appliedVolumes.get(source.id)) : "",
      ...(withContext ? [getRole(source), getContextInfo(source).names, getContextInfo(source).made] : []),
    ];
  });
  return formatExcelCsv([head, ...rows]);
}
