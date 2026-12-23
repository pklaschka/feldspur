/**
 * State of an export across restarts (issue #72).
 *
 * When exporting, a fingerprint is written into the project file: a SHA-256 over everything from the project that goes
 * into session transcript, document variables, companion log and montage video, plus size and modification time of
 * every original file and the chosen settings. Later the same fingerprint is recomputed and compared. If a part
 * differs, the export is outdated, and it can be said which part.
 *
 * The fingerprint is deliberately cautious: better “Veraltet” (outdated) once too often than showing an old export as
 * current.
 *
 * Context: “Ausgeben” (export) step and overview. `apps/desktop/src/main/export.ts` computes the fingerprint at the
 * start of an export (`exportFingerprint`), afterwards stores it in the export state (`ExportRecord`) and later
 * compares with `compareExport`; `packages/media/src/methods-summary.ts` uses the same comparison for the overview.
 */
import { createHash } from "node:crypto";
import { existsSync, statSync } from "node:fs";
import { join } from "node:path";
import type { ExportFingerprint, ExportRecord, ExportSettings, Id, ProjectStore, Source } from "@feldspur/core";
import { getBaseName, getDocumentVariables, formatProtocolCsv } from "./export.ts";
import { getSessionDataset } from "./dataset.ts";
import { formatText, toValidMontageFormat } from "./layout.ts";
import {
  createSessionTranscript,
  formatEntryText,
  getSessionTranscriptOptions,
  type SessionTranscript,
} from "./session-transcript.ts";

/**
 * Method of the fingerprint. Increase when what goes into an export changes, or when field names that go into the hash
 * change. 3: fields renamed for v0.6.0 (`…PlainDateTimeMs`, `continuesSourceId`, frames with `width`/`height`, the
 * volume setting `volumeMode`/`volumeManualGainDb`/`isVolumeCompressed`); exports from before say “older version”
 * instead of “content changed”. The volume fields and the montage segments'
 * `startPlainDateTimeMs`/`endPlainDateTimeMs` joined 3 while it was unreleased: no published version wrote a 3 without
 * them. 4: the sources lost `firstPage`/`pageSpread` (migration 26); a diary scan's numbering now lives in its scan
 * pages and reaches an export only through the page labels in the entries' text, so the hashed sources differ from 3
 * even where nothing exported changed. The devices' `timestampsAreUTC` (before `timestampsAreUtc`, #413), the frames'
 * `scanPageIndex` (before `page`, migration 26), the images' `diaryEntryFrame` (before `region`, #413), the sources'
 * `mainImageId` (before `partOf`, migration 29), the header's `montageModeLabel` (before `modeLabel`) and the further photos of a stack
 * in the entries' images joined 4 while it was unreleased.
 */
export const FINGERPRINT_VERSION = 4;

/** JSON with Maps as sorted entries and without functions, so the same state yields the same text. */
function toStableJson(value: unknown): string {
  return JSON.stringify(value, (_key, entry: unknown) => {
    if (entry instanceof Map)
      return [...entry.entries()].sort(([keyA], [keyB]) => String(keyA).localeCompare(String(keyB)));
    if (entry instanceof Uint8Array) return undefined;
    if (typeof entry === "function") return undefined;
    return entry;
  });
}

const getSha256 = (text: string) => createHash("sha256").update(text).digest("hex");

/** “size:mtime” of the file, or “missing”. Does not read the file. */
export function getFileStampText(path: string): string {
  try {
    const stats = statSync(path);
    return stats.isFile() ? `${stats.size}:${Math.round(stats.mtimeMs)}` : "missing";
  } catch {
    return "missing";
  }
}

/**
 * The part of the fingerprint about the content: computed from the finished session transcript, not from individual
 * tables. If a new table of the project file determines what is exported, it must go in here (checklist in AGENTS.md).
 */
function getContentHash(store: ProjectStore, sessionId: Id, sessionTranscript: SessionTranscript): string {
  const levels = store
    .listAudioAnalyses(sessionId)
    .map((analysis) => [analysis.sourceId, analysis.volumeLevelDb, analysis.version]);
  // Dataset details (issue #206) only if some are entered: that way the fingerprint otherwise stays as before.
  const dataset = getSessionDataset(store, sessionId);
  return getSha256(
    toStableJson({
      base: getBaseName(sessionTranscript),
      header: sessionTranscript.header,
      entries: sessionTranscript.entries.map((entry) => [
        entry.montageMs,
        entry.kind,
        formatEntryText(entry),
        entry.images,
      ]),
      // Context only if there is some: that way the fingerprint of sessions without context stays as before issue #108.
      ...(sessionTranscript.context.length ? { context: sessionTranscript.context } : {}),
      segments: sessionTranscript.plan.segments,
      durationMs: sessionTranscript.plan.durationMs,
      // Without the clock a position follows (`Placement.clock`): it says nothing about what is exported, and leaving
      // it out keeps the fingerprint of exports from before the field.
      placements: new Map(
        [...sessionTranscript.resolvedTimeline.placements].map(([sourceId, { clock: _clock, ...placement }]) => [
          sourceId,
          placement,
        ]),
      ),
      // Without the sources' context fields (issue #108) and image description: they change the fingerprint only via
      // `context` and `entries`.
      sources: sessionTranscript.input.sources.map(
        ({ role: _r, contextOrder: _o, contextMade: _m, imageDescription: _d, ...rest }) => rest,
      ),
      devices: sessionTranscript.input.devices,
      persons: store.listPersons(),
      levels,
      // Companion log computed here without the applied volume; the measured volume levels go in via `levels`.
      protocol: formatProtocolCsv(store, sessionTranscript),
      variables: getDocumentVariables(sessionTranscript, getBaseName(sessionTranscript)),
      ...(Object.keys(dataset).length ? { dataset } : {}),
    }),
  );
}

/** Fingerprint of the current state for the settings `settings`. */
export function exportFingerprint(store: ProjectStore, sessionId: Id, settings: ExportSettings): ExportFingerprint {
  const montageMode = settings.realtime ? "realtime" : "episodes";
  const sessionTranscript = createSessionTranscript(
    store,
    sessionId,
    getSessionTranscriptOptions(store, sessionId, montageMode),
  );
  const originals: Record<string, string> = {};
  for (const source of sessionTranscript.input.sources) originals[source.id] = getFileStampText(source.originalPath);
  return { version: FINGERPRINT_VERSION, content: getContentHash(store, sessionId, sessionTranscript), originals };
}

/** Why an export no longer matches the project; empty = current. */
export interface ExportDifference {
  kind: "version" | "content" | "settings" | "originals-changed" | "originals-missing" | "sources";
  text: string;
  /** Short labels of affected sources (for originals). */
  labels?: string[];
}

/** Result of `compareExport` for the display “Aktuell” (current) or “Veraltet” (outdated). */
export interface ExportStatus {
  /** The last export as stored in the project file. */
  record: ExportRecord;
  /** Empty = the export still matches the project. */
  differences: ExportDifference[];
  /** Files of the export that are no longer in the folder. */
  missingFiles: string[];
}

/** The switches among the settings (all except the video format). */
type Switch = Exclude<keyof ExportSettings, "videoHeight" | "videoFps">;

/** Wording of each setting, switched on and off, for the sentence “damals …, jetzt …” (then …, now …). */
const SETTING_TEXT: Record<Switch, [on: string, off: string]> = {
  video: ["mit Montagevideo", "ohne Montagevideo"],
  resolve: ["mit Schnittliste für Resolve", "ohne Schnittliste für Resolve"],
  mixAudio: ["Ton aller Geräte gemischt", "nur Ton der Hauptquelle"],
  deviceTracks: ["mit einer Tonspur je Gerät", "ohne Tonspuren je Gerät"],
  viewer: ["mit Viewer", "ohne Viewer"],
  realtime: ["in Echtzeit", "nach Episoden geschnitten"],
  readme: ["mit LIESMICH", "ohne LIESMICH"],
  changeLog: ["mit Änderungsprotokoll", "ohne Änderungsprotokoll"],
  manifest: ["mit Prüfsummenliste", "ohne Prüfsummenliste"],
  roCrate: ["mit Metadaten (RO-Crate)", "ohne Metadaten (RO-Crate)"],
  originals: ["mit Originalen und Projektdatei", "ohne Originale und Projektdatei"],
};

/** The settings that differ, as “damals …, jetzt …” (then …, now …). */
export function getSettingsDifferences(then: ExportSettings, now: ExportSettings): string[] {
  const differences = (Object.keys(SETTING_TEXT) as Switch[])
    // If a setting is missing in an older export, it counted as off.
    .filter((setting) => !!then[setting] !== !!now[setting])
    .map(
      (setting) =>
        `damals ${SETTING_TEXT[setting][then[setting] ? 0 : 1]}, jetzt ${SETTING_TEXT[setting][now[setting] ? 0 : 1]}`,
    );
  // The format only counts if a video is included then and now; otherwise the switch `video` already says it.
  // Older exports did not know it: they were 1280 × 720 at 25 frames/s.
  const getVideoFormat = (settings: ExportSettings) =>
    toValidMontageFormat({ height: settings.videoHeight ?? 720, fps: settings.videoFps ?? 25 });
  const videoFormatThen = getVideoFormat(then);
  const videoFormatNow = getVideoFormat(now);
  if (
    then.video &&
    now.video &&
    (videoFormatThen.height !== videoFormatNow.height || videoFormatThen.fps !== videoFormatNow.fps)
  )
    differences.push(`damals ${formatText(videoFormatThen)}, jetzt ${formatText(videoFormatNow)}`);
  return differences;
}

/**
 * Compare the last export with the current state. `settings` are the currently chosen settings: an export with other
 * settings is not the one you would get now.
 */
export function compareExport(
  store: ProjectStore,
  exportRecord: ExportRecord,
  settings: ExportSettings,
  now: ExportFingerprint = exportFingerprint(store, exportRecord.sessionId, settings),
): ExportStatus {
  const differences: ExportDifference[] = [];
  const then = exportRecord.fingerprint;
  if (then.version !== now.version) {
    differences.push({
      kind: "version",
      text: "Die Ausgabe stammt aus einer älteren Fassung von Feldspur, die anders ausgegeben hat.",
    });
  } else if (then.content !== now.content) {
    differences.push({
      kind: "content",
      text: "Im Einsatz hat sich seitdem etwas geändert (Zeiten, Mitschrift, Tagebuch, Episoden oder Angaben).",
    });
  }
  const settingsDiff = getSettingsDifferences(exportRecord.options, settings);
  if (settingsDiff.length) {
    const head = settingsDiff.length === 1 ? "Einstellung anders" : "Einstellungen anders";
    differences.push({ kind: "settings", text: `${head}: ${settingsDiff.join("; ")}.` });
  }
  // Originals: size and modification time per source, compared with the state at export.
  const sources = new Map<Id, Source>(store.listSources(exportRecord.sessionId).map((source) => [source.id, source]));
  const getSourceLabel = (id: Id) => sources.get(id)?.label ?? "?";
  const changed: Id[] = [];
  const missing: Id[] = [];
  for (const [id, stamp] of Object.entries(now.originals)) {
    const before = then.originals[id];
    if (before === undefined) continue; // new source: already part of the content
    if (stamp === "missing" && before !== "missing") missing.push(id);
    else if (stamp !== "missing" && stamp !== before) changed.push(id);
  }
  if (changed.length) {
    differences.push({
      kind: "originals-changed",
      text:
        changed.length === 1
          ? "Eine Originaldatei wurde seitdem verändert."
          : `${changed.length} Originaldateien wurden seitdem verändert.`,
      labels: changed.map(getSourceLabel),
    });
  }
  if (missing.length) {
    differences.push({
      kind: "originals-missing",
      text:
        missing.length === 1
          ? "Feldspur findet eine Originaldatei nicht mehr."
          : `Feldspur findet ${missing.length} Originaldateien nicht mehr.`,
      labels: missing.map(getSourceLabel),
    });
  }
  const added = Object.keys(now.originals).filter((id) => !(id in then.originals)).length;
  const removed = Object.keys(then.originals).filter((id) => !(id in now.originals)).length;
  if (then.version === now.version && (added || removed)) {
    const parts = [];
    if (added) parts.push(`${added} ${added === 1 ? "Quelle" : "Quellen"} dazugekommen`);
    if (removed) parts.push(`${removed} ${removed === 1 ? "Quelle" : "Quellen"} entfernt`);
    differences.push({ kind: "sources", text: `Seitdem ${parts.join(", ")}.` });
  }
  const missingFiles = exportRecord.files.filter((file) => !existsSync(join(exportRecord.dir, file)));
  return { record: exportRecord, differences, missingFiles };
}
