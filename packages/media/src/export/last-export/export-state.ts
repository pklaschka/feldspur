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
 * Context: the room “Ausgabe” (export) and the overview. `apps/desktop/src/main/export/scopes/session-export.ts` computes the
 * fingerprint at the start of an export (`getExportFingerprint`), afterwards stores it in the export state
 * (`ExportRecord`) and later compares with `compareExport`; `packages/media/src/export/documents/methods-numbers.ts` uses the same
 * comparison for the overview.
 */
import { createHash } from "node:crypto";
import { existsSync } from "node:fs";
import { join } from "node:path";
import {
  type ExportFingerprint,
  type ExportRecord,
  ExportSettings,
  type Id,
  type ProjectStore,
  type Source,
} from "@feldspur/core";
import { getFileStampText, MISSING_FILE_STAMP } from "./export-keep.ts";
import { getBaseName } from "../export-names.ts";
import { formatCompanionLogCsv, getDocumentVariables } from "../documents/index.ts";
import { createSessionTranscriptForExport } from "../export-settings.ts";
import { getSessionDataset } from "../../dataset/index.shared.ts";
import { formatEntryText, type SessionTranscript } from "../../session-transcript/index.shared.ts";

/**
 * Why the last export no longer matches the session and the chosen settings, as keys and values; the UI writes the
 * sentence. `compareExport` finds all but what the change log tells: `transcriptLinesChanged`, `deviceClockChanged`,
 * `deviceClockAnchorsChanged`, `sessionPartChanged` and `moreChangeLogSteps` take the place of `contentChanged` in the
 * app, which knows which steps concern a session (`apps/desktop/src/main/export/stale-export-reasons.ts`). All of them say
 * what came of the changes, however many steps it took; none names a step.
 */
export type StaleExportReason =
  /** Exported by a version of Feldspur that exported differently. */
  | { staleReasonKind: "olderVersion" }
  /** The last export was not finished (`ExportRecord.isIncomplete`). */
  | { staleReasonKind: "incomplete" }
  /** Lines of the transcript of a recording, as they came out since the export, however many steps it took. */
  | {
      staleReasonKind: "transcriptLinesChanged";
      /** Short label of the recording. */
      sourceLabel: string;
      addedLineCount: number;
      changedLineCount: number;
      removedLineCount: number;
    }
  /**
   * The clock of a device is set by hand differently than at the export; positive offsets run ahead of the reference
   * clock. `null`: not set by hand then (`beforeOffsetMs`) or now (`nowOffsetMs`); never both.
   */
  | {
      staleReasonKind: "deviceClockChanged";
      deviceLabel: string;
      beforeOffsetMs: number | null;
      nowOffsetMs: number | null;
    }
  /** The anchors that set the clock of a device, as they came out since the export. */
  | {
      staleReasonKind: "deviceClockAnchorsChanged";
      deviceLabel: string;
      addedAnchorCount: number;
      changedAnchorCount: number;
      removedAnchorCount: number;
    }
  /** One and the same detail of files is set differently than at the export; the files by short label. */
  | { staleReasonKind: "fileDetailChanged"; fileDetail: ChangedFileDetail; sourceLabels: string[] }
  /** Rows of another part of the session, as they came out since the export. */
  | {
      staleReasonKind: "sessionPartChanged";
      sessionPart: ChangedSessionPart;
      addedItemCount: number;
      changedItemCount: number;
      removedItemCount: number;
    }
  /** Further steps beyond the changes listed. */
  | { staleReasonKind: "moreChangeLogSteps"; stepCount: number }
  /** The content differs, and nothing above explains it. */
  | { staleReasonKind: "contentChanged" }
  | ExportSettingChange
  /** Originals that changed or went missing since, by short label. */
  | { staleReasonKind: "originalsChanged" | "originalsMissing"; sourceLabels: string[] }
  | { staleReasonKind: "sourcesAddedOrRemoved"; addedCount: number; removedCount: number };

/** One setting that was different at the last export; a reason of `StaleExportReason`. */
export type ExportSettingChange = {
  [Setting in keyof ExportSettings]: {
    staleReasonKind: "settingChanged";
    settingKey: Setting;
    before: ExportSettings[Setting];
    now: ExportSettings[Setting];
  };
}[keyof ExportSettings];

/** Result of `compareExport` for the display “Aktuell” (current) or “Veraltet” (outdated). */
export interface ExportStatus {
  /** The last export as stored in the project file. */
  lastExport: ExportRecord;
  /** Empty = the export still matches the project. */
  staleReasons: StaleExportReason[];
  /** Files of the export that are no longer in the folder. */
  missingFileNames: string[];
}

/**
 * The parts of a session whose changes since the last export are counted by rows (`sessionPartChanged`), each with the
 * table of the project file that holds it. Transcript lines and the clocks of the devices are not among them: they are
 * said with what came of them (`transcriptLinesChanged`, `deviceClockChanged`, `deviceClockAnchorsChanged`). Nor are
 * the working notes at files (`source_notes`): no export holds them.
 */
export const CHANGED_SESSION_PART_TABLE = {
  /** Name and settings of the project, the fields of the dataset. */
  projectDetails: "project_meta",
  /** Title, date, place and the further details of the session. */
  sessionDetails: "sessions",
  /** The researchers of the project. */
  researchers: "persons",
  /** Who was in the field at this session (= „Forschende im Feld“). */
  researchersInField: "session_persons",
  /** The devices: name, time zone, how their time stamps read, which one is the reference clock. */
  devices: "devices",
  /** What of a file has no name of its own in `CHANGED_FILE_DETAIL_COLUMNS`, for example its place in a series of
   * photos. Files that came or went, also from or to another session, are told by
   * `sourcesAddedOrRemoved`. */
  files: "sources",
  /** Times entered or decided for a file (= „Zeitbelege“). */
  timeEvidence: "time_evidence",
  /** Anchors that no device clock of the session can be named for; the others: `deviceClockAnchorsChanged`. */
  anchors: "sync_anchors",
  diaryEntries: "diary_entries",
  /** What is entered for the scan pages of a diary scan: label, double page, no entry, turn. */
  scanPages: "scan_pages",
  /** Episode boundaries moved by hand. */
  episodes: "episode_edits",
} as const satisfies Record<string, string>;

/** A part of a session that “Seitdem geändert” counts by rows: a key of `CHANGED_SESSION_PART_TABLE`. */
export type ChangedSessionPart = keyof typeof CHANGED_SESSION_PART_TABLE;

/**
 * The details of a file that are named when they changed since the last export (`fileDetailChanged`), each with the
 * columns of `sources` that hold it.
 */
export const CHANGED_FILE_DETAIL_COLUMNS = {
  /** How loud the recording is in the montage. */
  volume: ["volume_mode", "volume_manual_gain_db", "is_volume_compressed"],
  imageDescription: ["image_description"],
  /** Photo, diary page, note … */
  sourceKind: ["source_kind"],
  /** The device it was made with. */
  device: ["device_id"],
  /** Whether it is context, and the place and the date of making it has as context. */
  context: ["role", "context_order", "context_made"],
} as const satisfies Record<string, readonly string[]>;

/** A detail of a file that “Seitdem geändert” names: a key of `CHANGED_FILE_DETAIL_COLUMNS`. */
export type ChangedFileDetail = keyof typeof CHANGED_FILE_DETAIL_COLUMNS;

/**
 * Version of the fingerprint's method. Increase it when the content of an export changes, or when field names that go
 * into the hash change. An export with another version is reported as “older version” instead of “content changed”.
 *
 * The history. “Only the form” means that the content, the hash and the montage ID stay the same, so that only this
 * number tells an older export apart. Fields that were added to a version before its release are listed with it, as no
 * published version wrote it without them.
 * - 3: fields renamed for v0.6.0: `…PlainDateTimeMs` (also the montage segments'
 *   `startPlainDateTimeMs`/`endPlainDateTimeMs`), `continuesSourceId`, frames with `width`/`height`, the volume setting
 *   `volumeMode`/`volumeManualGainDb`/`isVolumeCompressed`.
 * - 4: `firstPage`/`pageSpread` removed from the sources (migration 26). The numbering of a diary scan is stored in its
 *   scan pages and only reaches an export through the page labels in the entries' text, so the hash differs from 3
 *   even if nothing exported changed. Renamed: the devices' `timestampsAreUtc` to `timestampsAreUTC` (#413), the
 *   frames' `page` to `scanPageIndex` (migration 26), the images' `region` to `diaryEntryFrame` (#413), the sources'
 *   `partOf` to `mainImageId` (migration 29), the header's `modeLabel` to `montageModeLabel`. Added: the other photos
 *   of a stack in the entries' images. The document name in the document variables has no “Feldtag_”.
 * - 5: the session transcript is written as an f4 transcript (`f4-transcript.ts`). Only the form.
 * - 6: in the .docx, “Uhr” follows the times of day, and the images of a line come before its time mark. Only the form;
 *   the montage video stays in the folder, because its key does not contain this number.
 * - 7: in the .docx, f4 mistakes no line for a speaker: the first time mark has its own line (“Beginn”), and the head
 *   of a line is repeated after a line break. Only the form.
 * - 8: the metadata follows the recommendations of RO-Crate 1.2: address of Feldspur, montage ID as a node, size of
 *   every source, links from the dataset to recordings and export. Only the form.
 * - 9: the companion log goes into the hash as it is written, including its open work, instead of in its form from
 *   before 4.
 * - 10: fields renamed with migration 36: `sourceKind`, `evidenceKind`, `diaryEntryMode`, in the context items
 *   `contextMode` and `contextPosition`, in the pages `diaryPageNumber`. Same content.
 * - 11: a sound recording is called “Ton” instead of “Audio” in the session transcript (“Ton A-01 beginnt”), the
 *   companion log and the viewer, as in the UI and the table for the methods section. The transcript's text is part of
 *   the montage ID, so its third part changes for every session with a sound recording (accepted before the first
 *   release, Zuri, 26.12.2026).
 * - 12: a recording that begins before the montage or after its end is listed in the session transcript with a note
 *   that the montage leaves it out (idle time there does not make the montage longer). The same applies to its
 *   transcript lines and sync signals. The third part of the montage ID changes for these sessions only.
 * - 13: an anchor found from sharp sounds has no line (“Sync-Signal”) in the session transcript, because it said how a
 *   clock was synced, not what happened in the field. Where such an anchor places a recording, “Zeit:” and the
 *   companion log name it like any other anchor found in the audio tracks (“Tonspur-Vergleich mit V-02”). The third
 *   part of the montage ID changes for sessions with such an anchor only. In the HTML file, a double click on the video
 *   does not interrupt the playback, and the keys are shown in groups.
 */
export const FINGERPRINT_VERSION = 13;

/** The settings that describe the montage video: they only count with a montage video then and now. */
const VIDEO_DETAIL_SETTINGS: ReadonlySet<keyof ExportSettings> = new Set([
  "videoHeight",
  "videoFps",
  "videoQuality",
  "deviceTracks",
]);

/**
 * Compare the last export with the current state. `settings` are the currently chosen settings: an export with other
 * settings is not the one you would get now.
 */
export function compareExport(
  store: ProjectStore,
  exportRecord: ExportRecord,
  settings: ExportSettings,
  now: ExportFingerprint = getExportFingerprint(store, exportRecord.sessionId, settings),
): ExportStatus {
  const staleReasons: StaleExportReason[] = [];
  if (exportRecord.isIncomplete) staleReasons.push({ staleReasonKind: "incomplete" });
  const then = exportRecord.fingerprint;
  if (then.version !== now.version) staleReasons.push({ staleReasonKind: "olderVersion" });
  else if (then.content !== now.content) staleReasons.push({ staleReasonKind: "contentChanged" });
  staleReasons.push(...getSettingChanges(exportRecord.exportSettings, settings));
  // Originals: size and modification time per source, compared with the state at export.
  const sources = new Map<Id, Source>(store.listSources(exportRecord.sessionId).map((source) => [source.id, source]));
  const getSourceLabel = (id: Id) => sources.get(id)?.label ?? "?";
  const changed: Id[] = [];
  const missing: Id[] = [];
  for (const [id, stamp] of Object.entries(now.originals)) {
    const before = then.originals[id];
    if (before === undefined) continue; // new source: already part of the content
    if (stamp === MISSING_FILE_STAMP && before !== MISSING_FILE_STAMP) missing.push(id);
    else if (stamp !== MISSING_FILE_STAMP && stamp !== before) changed.push(id);
  }
  if (changed.length)
    staleReasons.push({ staleReasonKind: "originalsChanged", sourceLabels: changed.map(getSourceLabel) });
  if (missing.length)
    staleReasons.push({ staleReasonKind: "originalsMissing", sourceLabels: missing.map(getSourceLabel) });
  const addedCount = Object.keys(now.originals).filter((id) => !(id in then.originals)).length;
  const removedCount = Object.keys(then.originals).filter((id) => !(id in now.originals)).length;
  if (then.version === now.version && (addedCount || removedCount))
    staleReasons.push({ staleReasonKind: "sourcesAddedOrRemoved", addedCount, removedCount });
  const missingFileNames = exportRecord.files.filter((file) => !existsSync(join(exportRecord.folder, file)));
  return { lastExport: exportRecord, staleReasons, missingFileNames };
}

/**
 * Fingerprint of the current state for the settings `settings`.
 *
 * @param sessionTranscript The session as an export with these settings tells it, if the caller has it already.
 */
export function getExportFingerprint(
  store: ProjectStore,
  sessionId: Id,
  settings: ExportSettings,
  sessionTranscript: SessionTranscript = createSessionTranscriptForExport(store, sessionId, settings),
): ExportFingerprint {
  const originals: Record<string, string> = {};
  for (const source of sessionTranscript.timelineInput.sources)
    originals[source.id] = getFileStampText(source.originalPath);
  return { version: FINGERPRINT_VERSION, content: getContentHash(store, sessionId, sessionTranscript), originals };
}

/** The settings that differ between two exports, in the order of `ExportSettings`. */
export function getSettingChanges(before: ExportSettings, now: ExportSettings): ExportSettingChange[] {
  // Older exports did not know every setting; the model says what a missing one meant.
  const completeBefore = ExportSettings.parse(before);
  return (Object.keys(ExportSettings.shape) as (keyof ExportSettings)[])
    .filter((settingKey) => completeBefore[settingKey] !== now[settingKey])
    .filter((settingKey) => !VIDEO_DETAIL_SETTINGS.has(settingKey) || (completeBefore.video && now.video))
    .map(
      (settingKey) =>
        // The setting's name and its two values belong together; TypeScript cannot follow that through the variable.
        ({
          staleReasonKind: "settingChanged",
          settingKey,
          before: completeBefore[settingKey],
          now: now[settingKey],
        }) as ExportSettingChange,
    );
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
  // Who was present (= „Forschende im Feld“) is listed in LIESMICH and metadata; only if someone is entered, as with
  // the dataset.
  const presentSessionIdsByPerson = store.getPresentSessionIdsByPerson();
  const persons = store.listPersons();
  const presentPersonIds = persons
    .filter((person) => presentSessionIdsByPerson.get(person.id)?.includes(sessionId))
    .map((person) => person.id);
  // Whether the date is still to come stays out: a session without one is never exported, so it is the same for every
  // export.
  const { isDateUnknown: _isDateUnknown, ...header } = sessionTranscript.header;
  return getSha256(
    toStableJson({
      base: getBaseName(store, sessionTranscript),
      header,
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
      // Without the clock a position follows (`Placement.clock`) and whether its date is unknown
      // (`Placement.isDateUnknown`): both say nothing about what is exported, and leaving them out keeps the
      // fingerprint of exports from before.
      placements: new Map(
        [...sessionTranscript.resolvedTimeline.placements].map(
          ([sourceId, { clock: _clock, isDateUnknown: _isDateUnknown, ...placement }]) => [sourceId, placement],
        ),
      ),
      // Without the sources' context fields (issue #108) and image description: they change the fingerprint only via
      // `context` and `entries`.
      sources: sessionTranscript.timelineInput.sources.map(
        ({ role: _r, contextOrder: _o, contextMade: _m, imageDescription: _d, ...rest }) => rest,
      ),
      devices: sessionTranscript.timelineInput.devices,
      persons,
      levels,
      // With the open work of every file, but without the applied volume and the state of the originals: the measured
      // volume levels go in via `levels`, the originals via their stamps.
      companionLog: formatCompanionLogCsv(store, sessionTranscript),
      variables: getDocumentVariables(sessionTranscript, getBaseName(store, sessionTranscript)),
      ...(Object.keys(dataset).length ? { dataset } : {}),
      ...(presentPersonIds.length ? { present: presentPersonIds } : {}),
    }),
  );
}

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

function getSha256(text: string) {
  return createHash("sha256").update(text).digest("hex");
}
