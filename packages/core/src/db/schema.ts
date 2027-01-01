/**
 * SQLite schema of a .feldspur project file (Drizzle).
 * Changes here always need a new migration in migrations.ts. The migrations are what holds in the file;
 * test/schema.test.ts compares both versions (columns, defaults, foreign keys, indexes).
 *
 * Used only by `packages/core/src/db/store.ts` (queries) and the schema test. What the columns mean is documented on
 * the fields of the same name in `packages/core/src/model.ts`; here they are camelCase, in the file snake_case. Tables:
 * `sessions` = Einsätze, `sources` = Quellen, `devices` = Geräte, `time_evidence` = Zeitbelege, `sync_anchors` = Anker,
 * `diary_entries` = Tagebucheinträge, `transcript_lines` = Mitschrift, `source_notes` = working notes (Arbeitsnotizen),
 * `episode_edits` = episodes by hand, `session_persons` = who was present at a session (= „Forschende im Feld“),
 * `scan_pages` = scan pages (= „Scanseiten“) of diary scans, `scan_page_counts` = PDF page counts (cache).
 */
import { sql } from "drizzle-orm";
import type { Decision, ExportFingerprint, ExportSettings, ReusableFileKeys } from "../model.ts";
import {
  blob,
  check,
  integer,
  real,
  sqliteTable,
  text,
  uniqueIndex,
  index,
  primaryKey,
  type AnySQLiteColumn,
} from "drizzle-orm/sqlite-core";

/** A frame of a diary entry, as stored as JSON in `diary_entries.frames` (`DiaryEntry.frames`). */
export interface DiaryEntryFrameRow {
  sourceId: string;
  scanPageIndex?: number;
  x: number;
  y: number;
  width: number;
  height: number;
  diaryPageNumber?: number | null;
}

/** Details about the project file itself as key and value, e.g. `project_name`, `format`, `created_at`. */
export const projectMeta = sqliteTable("project_meta", {
  key: text("key").primaryKey(),
  value: text("value").notNull(),
});

export const sessions = sqliteTable("sessions", {
  id: text("id").primaryKey(),
  title: text("title").notNull(),
  date: text("date").notNull(),
  place: text("place").notNull().default(""),
  timeZone: text("time_zone").notNull(),
  diaryLookbackMs: integer("diary_lookback_ms").notNull(),
  extra: json<Record<string, string>>("extra")
    .notNull()
    .default(sql`'{}'`),
  episodes: bool("episodes").notNull().default(false),
  dataset: json<Record<string, string>>("dataset")
    .notNull()
    .default(sql`'{}'`),
  isDateFollowingMaterial: bool("is_date_following_material").notNull().default(false),
  isDateUnknown: bool("is_date_unknown").notNull().default(false),
});

export const persons = sqliteTable("persons", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  role: text("role").notNull().default(""),
  short: text("short").notNull().default(""),
  orcid: text("orcid").notNull().default(""),
});

/** Who was present at a session (= „Forschende im Feld“): researchers of the project, chosen per session. */
export const sessionPersons = sqliteTable(
  "session_persons",
  {
    sessionId: text("session_id")
      .notNull()
      .references(() => sessions.id, { onDelete: "cascade" }),
    personId: text("person_id")
      .notNull()
      .references(() => persons.id, { onDelete: "cascade" }),
  },
  (table) => [
    primaryKey({ columns: [table.sessionId, table.personId] }),
    index("session_persons_person").on(table.personId),
  ],
);

export const devices = sqliteTable(
  "devices",
  {
    id: text("id").primaryKey(),
    sessionId: text("session_id")
      .notNull()
      .references(() => sessions.id, { onDelete: "cascade" }),
    label: text("label").notNull(),
    personId: text("person_id").references(() => persons.id, { onDelete: "set null" }),
    matchKey: text("match_key").notNull().default(""),
    isReference: bool("is_reference").notNull().default(false),
    clockOffsetMs: integer("clock_offset_ms").notNull().default(0),
    clockOffsetUncertaintyMs: integer("clock_offset_uncertainty_ms").notNull().default(0),
    offsetBasis: text("offset_basis", { enum: ["reference", "manual", "anchor", "unknown"] })
      .notNull()
      .default("unknown"),
    // Deliberately different from the file (there 0 from migration 1; migration 5 set all existing devices to 1).
    // Drizzle writes this value itself on every insert without the field; the SQL default 0 only applies to raw SQL.
    // “true” is the safe value as in Zod: “false” would silently read UTC timestamps as local time. The schema test
    // lists this spot as a named exception (issue #191).
    timestampsAreUTC: bool("timestamps_are_utc").notNull().default(true),
    timeZone: text("time_zone"),
    filenamePattern: text("filename_pattern"),
    dateShiftDays: integer("date_shift_days").notNull().default(0),
    stampMeaning: text("stamp_meaning", { enum: ["auto", "start", "end"] })
      .notNull()
      .default("auto"),
  },
  (table) => [index("devices_session").on(table.sessionId)],
);

export const sources = sqliteTable(
  "sources",
  {
    id: text("id").primaryKey(),
    sessionId: text("session_id")
      .notNull()
      .references(() => sessions.id, { onDelete: "cascade" }),
    deviceId: text("device_id").references(() => devices.id, { onDelete: "set null" }),
    label: text("label").notNull(),
    sourceKind: text("source_kind", { enum: ["video", "audio", "photo", "diary", "note", "gps", "other"] }).notNull(),
    title: text("title").notNull().default(""),
    originalPath: text("original_path").notNull(),
    fileName: text("file_name").notNull(),
    sizeBytes: integer("size_bytes").notNull(),
    sha256: text("sha256").notNull(),
    durationMs: integer("duration_ms"),
    metadata: json<Record<string, unknown>>("metadata")
      .notNull()
      .default(sql`'{}'`),
    importedAt: text("imported_at").notNull(),
    mainImageId: text("main_image_id").references((): AnySQLiteColumn => sources.id, { onDelete: "set null" }),
    continuesSourceId: text("continues_source_id").references((): AnySQLiteColumn => sources.id, {
      onDelete: "set null",
    }),
    volumeMode: text("volume_mode", { enum: ["auto", "manual", "off"] })
      .notNull()
      .default("auto"),
    volumeManualGainDb: real("volume_manual_gain_db").notNull().default(0),
    isVolumeCompressed: bool("is_volume_compressed").notNull().default(true),
    role: text("role", { enum: ["timeline", "context"] })
      .notNull()
      .default("timeline"),
    contextOrder: integer("context_order"),
    contextMade: text("context_made").notNull().default(""),
    imageDescription: text("image_description").notNull().default(""),
  },
  (source) => [
    index("sources_session").on(source.sessionId),
    uniqueIndex("sources_session_sha").on(source.sessionId, source.sha256),
    uniqueIndex("sources_session_label").on(source.sessionId, source.label),
  ],
);

export const evidence = sqliteTable(
  "time_evidence",
  {
    id: text("id").primaryKey(),
    sourceId: text("source_id")
      .notNull()
      .references(() => sources.id, { onDelete: "cascade" }),
    evidenceKind: text("evidence_kind", {
      enum: ["metadata", "filename", "spoken", "anchor", "manual", "checked"],
    }).notNull(),
    clock: text("clock", { enum: ["device", "reference"] }).notNull(),
    atMediaMs: integer("at_media_ms").notNull().default(0),
    plainDateTimeMs: integer("plain_date_time_ms").notNull(),
    isDateUnknown: bool("is_date_unknown").notNull().default(false),
    epochMs: integer("epoch_ms"),
    uncertaintyMs: integer("uncertainty_ms").notNull(),
    detail: text("detail").notNull(),
    raw: text("raw").notNull().default(""),
    enabled: bool("enabled").notNull().default(true),
    decision: json<Decision>("decision"),
  },
  (table) => [index("evidence_source").on(table.sourceId)],
);

export const anchors = sqliteTable(
  "sync_anchors",
  {
    id: text("id").primaryKey(),
    sessionId: text("session_id")
      .notNull()
      .references(() => sessions.id, { onDelete: "cascade" }),
    kind: text("kind", { enum: ["sharp-sound", "audio-correlation", "manual"] }).notNull(),
    aSourceId: text("a_source_id")
      .notNull()
      .references(() => sources.id, { onDelete: "cascade" }),
    aAtMediaMs: integer("a_at_media_ms").notNull(),
    bSourceId: text("b_source_id")
      .notNull()
      .references(() => sources.id, { onDelete: "cascade" }),
    bAtMediaMs: integer("b_at_media_ms").notNull(),
    uncertaintyMs: integer("uncertainty_ms").notNull(),
    note: text("note").notNull().default(""),
    enabled: bool("enabled").notNull().default(true),
    proposed: bool("proposed").notNull().default(false),
    confidence: real("confidence"),
    matchingSharpSoundCount: integer("matching_sharp_sound_count"),
  },
  (table) => [index("anchors_session").on(table.sessionId)],
);

export const diaryEntries = sqliteTable(
  "diary_entries",
  {
    id: text("id").primaryKey(),
    sessionId: text("session_id")
      .notNull()
      .references(() => sessions.id, { onDelete: "cascade" }),
    frames: json<DiaryEntryFrameRow[]>("frames")
      .notNull()
      .default(sql`'[]'`),
    notedAtPlainDateTimeMs: integer("noted_at_plain_date_time_ms"),
    lookbackMs: integer("lookback_ms"),
    diaryEntryMode: text("diary_entry_mode", { enum: ["scan", "short", "full"] })
      .notNull()
      .default("scan"),
    shortText: text("short_text").notNull().default(""),
    fullText: text("full_text").notNull().default(""),
    role: text("role", { enum: ["timeline", "context"] })
      .notNull()
      .default("timeline"),
    contextOrder: integer("context_order"),
    title: text("title").notNull().default(""),
    contextMade: text("context_made").notNull().default(""),
    contextRefs: json<string[]>("context_refs")
      .notNull()
      .default(sql`'[]'`),
    marginNoteOfDiaryEntryId: text("margin_note_of_diary_entry_id").references((): AnySQLiteColumn => diaryEntries.id, {
      onDelete: "set null",
    }),
    isEndConfirmed: bool("is_end_confirmed").notNull().default(false),
    isTranscribed: bool("is_transcribed").notNull().default(false),
  },
  (table) => [index("diary_session").on(table.sessionId)],
);

/**
 * What is entered for one scan page (= „Scanseite“: an image or a PDF page of a diary scan); a row only where something
 * is entered (`ScanPage` in `packages/core/src/model.ts`).
 */
export const scanPages = sqliteTable(
  "scan_pages",
  {
    sourceId: text("source_id")
      .notNull()
      .references(() => sources.id, { onDelete: "cascade" }),
    scanPageIndex: integer("scan_page_index").notNull(),
    ownDiaryPageLabel: text("own_diary_page_label"),
    isScanSpread: bool("is_scan_spread"),
    hasNoDiaryEntry: bool("has_no_diary_entry").notNull().default(false),
    /** How far the page is shown turned, in degrees clockwise: 0, 90, 180 or 270 (`ROTATION_DEGREES`). */
    rotationDegrees: integer("rotation_degrees").notNull().default(0),
  },
  (table) => [
    primaryKey({ columns: [table.sourceId, table.scanPageIndex] }),
    check("scan_pages_rotation_degrees", sql`${table.rotationDegrees} IN (0, 90, 180, 270)`),
  ],
);

/**
 * Cached page count of a PDF scan, read with pdf.js when collecting (`packages/media/src/pdf-pages.ts`); valid for the
 * file with this checksum. Can be read again at any time.
 */
export const scanPageCounts = sqliteTable("scan_page_counts", {
  sourceId: text("source_id")
    .primaryKey()
    .references(() => sources.id, { onDelete: "cascade" }),
  sha256: text("sha256").notNull(),
  scanPageCount: integer("scan_page_count").notNull(),
});

export const transcriptLines = sqliteTable(
  "transcript_lines",
  {
    id: text("id").primaryKey(),
    sourceId: text("source_id")
      .notNull()
      .references(() => sources.id, { onDelete: "cascade" }),
    atMediaMs: integer("at_media_ms").notNull(),
    speaker: text("speaker").notNull().default(""),
    text: text("text").notNull().default(""),
    isUnreadImport: bool("is_unread_import").notNull().default(false),
  },
  (table) => [index("transcript_source").on(table.sourceId, table.atMediaMs)],
);

export const sourceNotes = sqliteTable(
  "source_notes",
  {
    id: text("id").primaryKey(),
    sourceId: text("source_id")
      .notNull()
      .references(() => sources.id, { onDelete: "cascade" }),
    fromMediaMs: integer("from_media_ms"),
    toMediaMs: integer("to_media_ms"),
    text: text("text").notNull().default(""),
    done: integer("done", { mode: "boolean" }).notNull().default(false),
    createdAt: text("created_at").notNull(),
  },
  (table) => [index("source_notes_source").on(table.sourceId)],
);

export const episodeEdits = sqliteTable(
  "episode_edits",
  {
    id: text("id").primaryKey(),
    sourceId: text("source_id")
      .notNull()
      .references(() => sources.id, { onDelete: "cascade" }),
    fromMediaMs: integer("from_media_ms").notNull(),
    toMediaMs: integer("to_media_ms").notNull(),
    mode: text("mode", { enum: ["include", "exclude"] }).notNull(),
    createdAt: text("created_at").notNull(),
  },
  (table) => [index("episode_edits_source").on(table.sourceId)],
);

/**
 * Permanent change log. Written only by triggers (see history.ts); one row per changed row, with the columns before and
 * after as JSON. `stepNumber` groups the rows of one action, `label` is its label (empty for changes without a label,
 * such as collecting).
 */
export const changeLog = sqliteTable(
  "change_log",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    at: text("at").notNull(),
    stepNumber: integer("step_number"),
    label: text("label"),
    tableName: text("table_name").notNull(),
    op: text("op", { enum: ["insert", "update", "delete"] }).notNull(),
    rowKey: text("row_key").notNull(),
    before: text("before"),
    after: text("after"),
  },
  (table) => [index("change_log_step_number").on(table.stepNumber)],
);

/** Cached audio analysis per source (`AudioAnalysis`); can be recomputed at any time. */
export const audioAnalysis = sqliteTable("audio_analysis", {
  sourceId: text("source_id")
    .primaryKey()
    .references(() => sources.id, { onDelete: "cascade" }),
  envelope: blob("envelope", { mode: "buffer" }).notNull(),
  envelopeRate: integer("envelope_rate").notNull(),
  noiseFloorDb: real("noise_floor_db").notNull(),
  idle: json<{ startMediaMs: number; endMediaMs: number }[]>("idle")
    .notNull()
    .default(sql`'[]'`),
  loudInIdle: json<{ atMediaMs: number; aboveFloorDb: number }[]>("loud_in_idle")
    .notNull()
    .default(sql`'[]'`),
  volumeLevelDb: real("volume_level_db"),
  version: integer("version").notNull(),
  analyzedAt: text("analyzed_at").notNull(),
});

/** Last export per session and folder: which files, with which settings and with which fingerprint. */
export const exportRecords = sqliteTable(
  "export_records",
  {
    sessionId: text("session_id")
      .notNull()
      .references(() => sessions.id, { onDelete: "cascade" }),
    exportedAt: text("exported_at").notNull(),
    folder: text("folder").notNull(),
    files: json<string[]>("files")
      .notNull()
      .default(sql`'[]'`),
    durationMs: integer("duration_ms").notNull(),
    exportSettings: json<ExportSettings>("export_settings")
      .notNull()
      .default(sql`'{}'`),
    fingerprint: json<ExportFingerprint>("fingerprint")
      .notNull()
      .default(sql`'{}'`),
    montageId: text("montage_id").notNull().default(""),
    tookDurationMs: integer("took_duration_ms"),
    newestExportedStepNumber: integer("newest_exported_step_number"),
    reusableFileKeys: json<ReusableFileKeys>("reusable_file_keys")
      .notNull()
      .default(sql`'{}'`),
    fileStamps: json<Record<string, string>>("file_stamps")
      .notNull()
      .default(sql`'{}'`),
    isIncomplete: bool("is_incomplete").notNull().default(false),
  },
  (table) => [primaryKey({ columns: [table.sessionId, table.folder] })],
);

// Column shorthands: JSON stored as text, or boolean as 0/1.
function json<T>(name: string) {
  return text(name, { mode: "json" }).$type<T>();
}
function bool(name: string) {
  return integer(name, { mode: "boolean" });
}
