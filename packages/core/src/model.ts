/**
 * Feldspur's data model.
 *
 * Project (.feldspur file) → sessions → sources. Every source belongs to a device, every device to a researcher. The
 * position of a source on the timeline is never stored directly but computed from its time evidence (`TimeEvidence`),
 * its device's clock offset and sync anchors (see resolve.ts). That way it always stays traceable what a placement is
 * based on.
 *
 * The Zod schemas are type and validation at once: `packages/core/src/db/store.ts` uses them to validate everything
 * that goes into the project file or is read from it. The corresponding tables are in `packages/core/src/db/schema.ts`.
 * The UI reaches the types via `@feldspur/core/model`.
 *
 * German ↔ code: Einsatz = `FieldSession`, Quelle = `Source`, Gerät = `Device`, Zeitbeleg = `TimeEvidence`, Anker =
 * `SyncAnchor`, Tagebucheintrag = `DiaryEntry`, Art des Eintrags = `DiaryEntryKind`, Randnotiz = a `DiaryEntry` with
 * `marginNoteOfDiaryEntryId`, Scanseite = `ScanPage`, Mitschrift-Zeile = `TranscriptLine`, Kontext/Chronologie =
 * `Role`, Abweichung = `clockOffsetMs`, Bezugszeitraum = `lookbackMs`.
 */
import { z } from "zod";
import { MONTAGE_QUALITIES, type MontageQuality } from "./montage.ts";
import { toMilliseconds } from "./time.ts";

/**
 * How much text a context item brings (`ContextView`, `LabelledContextItem`): the same three modes as a diary entry.
 * A source with text counts as “full”, one without as “scan”.
 */
export type ContextMode = DiaryEntryMode;

/** Identifier of a row in the project file. `ProjectStore` assigns a UUID if none is given. */
export const Id = z.string().min(1);
export type Id = z.infer<typeof Id>;

/** Date and time at the session's place in ms (see time.ts). */
const PlainDateTimeMs = z.number().int();
/** Position within a source in ms from the start of the file. */
const MediaMs = z.number().int().nonnegative();

/**
 * Role of a source or a diary entry: “timeline” = belongs on the timeline (chronology); “context” = deliberately
 * without a time of day, applies to the whole day (map, list of people, interim summary) and is listed in the session
 * transcript before the first timestamp. Time evidence and noted-at time stay stored but are dormant.
 */
export const Role = z.enum(["timeline", "context"]);
export type Role = z.infer<typeof Role>;

/**
 * Kind of source. Determines the short label (V, A, F, T, N, G, X; `LABEL_PREFIX` in `packages/core/src/db/store.ts`)
 * and the shape on the timeline: “video” and “audio” are ranges, everything else points in time. “diary” = diary scan
 * (image or PDF), “note” = text file, “gps” = track recording. Detected from file extension and name when collecting
 * (`packages/media/src/import/classify.ts`); photo and diary scan can be switched by hand (`setSourceKind` in
 * `apps/desktop/src/main/diary/page-images.ts`).
 */
export const SourceKind = z.enum(["video", "audio", "photo", "diary", "note", "gps", "other"]);
export type SourceKind = z.infer<typeof SourceKind>;

/**
 * Dataset details (issue #206): what researchers say about their material, all optional and as text. Entered once for
 * the project (`project_meta`, key `dataset`), overridable per session (`FieldSession.dataset`); an empty field in the
 * session means “as in the project”. People one per line, keywords separated by commas. Read and merged in
 * `packages/media/src/dataset/dataset.shared.ts`.
 */
export const DatasetInfo = z.object({
  title: z.string().optional(),
  /** Creators, one person per line, optionally followed by an ORCID. */
  creators: z.string().optional(),
  /** Contributors, like `creators`, each optionally followed by a tab and the role in which they contributed. */
  contributors: z.string().optional(),
  description: z.string().optional(),
  /** Keywords, separated by commas. */
  keywords: z.string().optional(),
  /** Licence as a name (“CC BY 4.0”) or address. */
  license: z.string().optional(),
  /** Access: who gets the data under which conditions. Deliberately without a default. */
  access: z.string().optional(),
  /** Part of: larger project, study or collection, ideally with DOI or address. */
  partOf: z.string().optional(),
});
export type DatasetInfo = z.infer<typeof DatasetInfo>;

/** A field session: one day, one place, one later MAXQDA document. */
export const FieldSession = z.object({
  id: Id,
  title: z.string().min(1),
  /**
   * Calendar day on which the session begins, "2026-09-14"; see `isDateFollowingMaterial` for where it comes from. No
   * day in the field while it still waits for the material (`isDateUnknown`).
   */
  date: z.iso.date(),
  place: z.string().default(""),
  /** IANA time zone of the place, to convert UTC timestamps into local time. */
  timeZone: z.string().default("Europe/Berlin"),
  /** Default lookback for diary entries: this far back before the noted-at time an entry reaches. */
  diaryLookbackMs: z
    .number()
    .int()
    .nonnegative()
    .default(toMilliseconds({ minutes: 15 })),
  /** Optional fields for the source citation (DOI, project number, …). */
  extra: z.record(z.string(), z.string()).default({}),
  /**
   * Form episodes (periods with an audible recording, intervals in between). Only on request:
   * without them the timeline shows no episodes and the export runs in real time without episode lines.
   */
  episodes: z.boolean().default(false),
  /** Dataset details only for this session (issue #206); whatever is missing comes from the project. */
  dataset: DatasetInfo.default({}),
  /**
   * The date follows the material: it is the day of the earliest placed recording and moves when an earlier one comes
   * in (`apps/desktop/src/main/time-evidence/material-date.ts`). Before any recording is placed, `date` is the day the session was
   * created. Becomes false once a date is set by hand; sessions from before migration 25 are all dated by hand.
   */
  isDateFollowingMaterial: z.boolean().default(false),
  /**
   * The date follows the material, and no recording says the date yet, also where a typed time of day places one:
   * `date` is then only the day the session was created on. Nobody may take it for the day in the field: whoever shows,
   * prints or names something by the date asks this first. Stored, although it follows from the places of the
   * recordings, so that a session can be listed without resolving its timeline; every step that can change it brings it
   * up to date (`apps/desktop/src/main/time-evidence/material-date.ts`), and the change log leaves it out (`DERIVED_COLUMNS`,
   * `db/history.ts`).
   */
  isDateUnknown: z.boolean().default(false),
});
export type FieldSession = z.infer<typeof FieldSession>;

/** Researcher who owns devices (`Device.personId`). Applies to the whole project, not per session. */
export const Person = z.object({
  id: Id,
  name: z.string().min(1),
  /** Role or remark in the person's own words, e.g. "Hilfskraft", "nur am 10.09. dabei". */
  role: z.string().default(""),
  /** Short label the UI shows where the full name is too long, e.g. "TB". */
  short: z.string().default(""),
  /** ORCID iD in four blocks (`0000-0002-1825-0097`); empty if none is known. */
  orcid: z.string().default(""),
});
export type Person = z.infer<typeof Person>;

/**
 * Where a device's clock offset comes from: “reference” = the device is the reference clock, “manual” = entered by
 * hand, “anchor” = stored from an anchor, “unknown” = not synced yet. Offsets that time resolution computes from
 * anchors or announcements are not stored here but in `DeviceClock` (`packages/core/src/resolve.ts`).
 */
export const OffsetBasis = z.enum(["reference", "manual", "anchor", "unknown"]);
export type OffsetBasis = z.infer<typeof OffsetBasis>;

/**
 * Device (`Device`): anything with its own clock, including the diary. Belongs to exactly one session. This is where it
 * is defined how the timestamps of its sources are read: clock offset, UTC or local time, time zone, file name pattern.
 */
/** What a recording's creation time means, see `Device.stampMeaning`. */
export const StampMeaning = z.enum(["auto", "start", "end"]);
export type StampMeaning = z.infer<typeof StampMeaning>;

export const Device = z.object({
  id: Id,
  sessionId: Id,
  label: z.string().min(1),
  personId: Id.nullable().default(null),
  /** Identifying feature on import (manufacturer/model or file name family). */
  matchKey: z.string().default(""),
  /** The session's reference clock. Exactly one device per session should be it. */
  isReference: z.boolean().default(false),
  /**
   * Clock offset: device clock minus reference clock. Positive = device is ahead.
   * Camera is 2:47 ahead → +167000. Only valid if offsetBasis ≠ "unknown".
   */
  clockOffsetMs: z.number().int().default(0),
  /** ± uncertainty of the offset in ms. */
  clockOffsetUncertaintyMs: z.number().int().nonnegative().default(0),
  offsetBasis: OffsetBasis.default("unknown"),
  /**
   * Timestamps marked as UTC (creation_time "…Z") are UTC according to the format and are converted to the
   * session's local time. Some cameras write local time there, though;
   * for such devices false (detected from the file name when collecting, or switched by hand).
   */
  timestampsAreUTC: z.boolean().default(true),
  /**
   * Time zone the device clock is set to (IANA, e.g. "UTC", "America/New_York").
   * null = like the session. The device's local-time evidence is converted from here into session time.
   */
  timeZone: z.string().nullable().default(null),
  /** Own file name pattern, e.g. "REC_YYYYMMDD_hhmm". */
  filenamePattern: z.string().nullable().default(null),
  /**
   * The device clock showed a wrong day (reset after a battery change, never set): this many days are added to
   * everything it shows. Real day minus shown day; the time of day stays. Independent of the clock offset, which says
   * how far the clock is off once the day is right.
   */
  dateShiftDays: z.number().int().default(0),
  /**
   * What the creation time in the device's recordings means: the start, the end, or (“auto”) whatever file names
   * and overlaps suggest when collecting (`isStampAtEndForDevice` in @feldspur/media).
   */
  stampMeaning: StampMeaning.default("auto"),
});
export type Device = z.infer<typeof Device>;

/**
 * Source (`Source`): a collected original file with checksum and short label. Feldspur only remembers the path and the
 * checksum; the file itself stays where it is. The position on the timeline is not stored here.
 */
export const Source = z.object({
  id: Id,
  sessionId: Id,
  /** null = not assigned to a device; times of a device clock then count as not synced. */
  deviceId: Id.nullable(),
  /** Short label in the source citation: V-01, A-01, F-001, T-01. */
  label: z.string().min(1),
  sourceKind: SourceKind,
  title: z.string().default(""),
  /** Path of the original file at import time. Originals are never changed. */
  originalPath: z.string(),
  fileName: z.string(),
  sizeBytes: z.number().int().nonnegative(),
  /** Checksum of the original file; unique per session, the same file does not get in twice. */
  sha256: z.string().regex(/^[0-9a-f]{64}$/),
  /** Length for audio/video, otherwise null (point in time instead of range). */
  durationMs: z.number().int().nonnegative().nullable(),
  /** Technical metadata as read, unchanged for documentation. */
  metadata: z.record(z.string(), z.unknown()).default({}),
  importedAt: z.iso.datetime(),
  /**
   * Additional image of the same page (e.g. page in two photos, back side), or a photo in the stack of another one that
   * shows the same: id of its main image. Further images take over the position of the main image; a stack has one
   * description, on the main image.
   */
  mainImageId: Id.nullable().default(null),
  /**
   * Follow-up recording: this file seamlessly continues the named recording (a recorder splits a
   * continuous recording into several files). Start = end of the previous file.
   */
  continuesSourceId: Id.nullable().default(null),
  /**
   * Loudness when listening and in the montage (see volume.ts): automatically to the same
   * volume level, by hand (volumeManualGainDb) or unchanged. The original stays as it is.
   */
  volumeMode: z.enum(["auto", "manual", "off"]).default("auto"),
  volumeManualGainDb: z.number().default(0),
  /** Raise quiet passages (compressor). */
  isVolumeCompressed: z.boolean().default(true),
  /** Chronology or context (see Role). Diary pages become context via their entries, not here. */
  role: Role.default("timeline"),
  /** Desired position among the session's context items; null = none (then at the end by location). */
  contextOrder: z.number().int().nullable().default(null),
  /** Free text on when a context item was made (“am Vorabend”, the evening before). Only evidence, no position. */
  contextMade: z.string().default(""),
  /**
   * What an image file shows, in words (“Bildbeschreibung”); empty = none. Is written with the image in the session
   * transcript, so it can be searched for, and serves as its alternative text.
   */
  imageDescription: z.string().default(""),
});
export type Source = z.infer<typeof Source>;

/**
 * Kind of time evidence, from automatic to manual work (concept: “Fünf Zeitquellen”, five time sources).
 * - metadata: file metadata (creation_time, EXIF DateTimeOriginal)
 * - filename: time of day in the file name
 * - spoken: announced time of day (“es ist jetzt halb elf”), marked while listening
 * - anchor: derived from a sync anchor to an already placed source
 * - manual: placed by hand on the timeline; always wins
 * - checked: an uncertain position was checked and confirmed as it was; then counts as certain
 */
export const EvidenceKind = z.enum(["metadata", "filename", "spoken", "anchor", "manual", "checked"]);
export type EvidenceKind = z.infer<typeof EvidenceKind>;

/**
 * Deliberate decision on contradicting time evidence. Attached to the evidence of kind “checked”:
 * its position is the decided one; this records what it is based on and what the researcher saw at the time.
 */
export const Decision = z.object({
  /** When it was decided (ISO, UTC). */
  at: z.iso.datetime(),
  /** Evidence that is to apply; null = position confirmed without choosing evidence. */
  placementBasisId: Id.nullable(),
  /** Kind of the chosen evidence, so the sentence still holds when the evidence has been deleted. */
  placementBasisKind: z.string().default(""),
  reason: z.string().default(""),
  /** State at decision time: offset of each piece of evidence from the decided position. */
  seen: z.array(z.object({ id: Id, evidenceKind: z.string(), differenceMs: z.number().int() })).default([]),
});
export type Decision = z.infer<typeof Decision>;

/**
 * Which clock a time was read from; also says what a position rests on (`Placement.clock` in
 * `packages/core/src/resolve.ts`). The values are stored in the project file (`time_evidence.clock`).
 */
export const EvidenceClock = z.enum([
  /** The device's own clock, corrected by its offset; a position from it moves when the clock is synced again. */
  "device",
  /**
   * Reference time: the session's time against which device clocks are synced. Such a time needs no clock offset
   * (announcement, entered by hand, anchor, diary note); a new offset leaves a position from it where it is. Project
   * files before migration 22 stored it as `"true"` (“true time”).
   */
  "reference",
]);
export type EvidenceClock = z.infer<typeof EvidenceClock>;

/**
 * Time evidence (`TimeEvidence`): a statement of when a point in a source was. A source can have several;
 * `packages/core/src/resolve.ts` works out which applies and whether they contradict each other. Collecting creates the
 * kinds “metadata” and “filename” (`packages/media/src/import/evidence.ts`); “anchor” is derived by time resolution itself and
 * not stored; the others come from actions in the app.
 */
export const TimeEvidence = z.object({
  id: Id,
  sourceId: Id,
  evidenceKind: EvidenceKind,
  /**
   * Which clock the time was read from (`EvidenceClock`). Diary pages get no time evidence: their position follows from
   * the entries (`DiaryEntry.notedAtPlainDateTimeMs`), because one page can carry several times of day.
   */
  clock: EvidenceClock,
  /** Position in the source for which the time applies (0 = start). */
  atMediaMs: MediaMs.default(0),
  /** Date and time at the session's place that applied at this position (or that the device clock showed). */
  plainDateTimeMs: PlainDateTimeMs,
  /**
   * Only the time of day was stated, and nobody knew the day: typed while the session's date still waited for its
   * material (`FieldSession.isDateUnknown`). The day in `plainDateTimeMs` is then the one the session was created
   * on, and says nothing about the day in the field. Once a file states the day, the time moves there and the mark goes
   * (`apps/desktop/src/main/time-evidence/material-date.ts`); while the session's date is set by hand, the time counts on that day.
   */
  isDateUnknown: z.boolean().default(false),
  /**
   * If the value was marked as UTC: the moment (ms since 1970-01-01 00:00 UTC), to convert depending on the device
   * setting.
   */
  epochMs: z.number().int().nullable().default(null),
  /** ± uncertainty of the value itself. */
  uncertaintyMs: z.number().int().nonnegative(),
  /** Human-readable origin of the value: "EXIF DateTimeOriginal", "Dateiname REC_…". */
  detail: z.string(),
  /** Raw value as read, for the companion log. */
  raw: z.string().default(""),
  /** Switched-off evidence does not determine the position, but stays stored and visible in the comparison. */
  enabled: z.boolean().default(true),
  /** Only for kind "checked": the decision on a contradiction (older confirmations: null). */
  decision: Decision.nullable().optional(),
});
export type TimeEvidence = z.infer<typeof TimeEvidence>;

/**
 * Anchor (`SyncAnchor`): “this moment in source A = this moment in source B”. An anchor gives the clock offset of a
 * device, or directly the position of a source that has no time of its own (`packages/core/src/resolve.ts`).
 * `packages/media/src/analysis/sync.ts` suggests anchors of the kinds “sharp-sound” and “audio-correlation” (audio
 * tracks compared).
 */
export const SyncAnchor = z.object({
  id: Id,
  sessionId: Id,
  kind: z.enum(["sharp-sound", "audio-correlation", "manual"]),
  a: z.object({ sourceId: Id, atMediaMs: MediaMs }),
  b: z.object({ sourceId: Id, atMediaMs: MediaMs }),
  /** ± uncertainty with which the two points coincide. */
  uncertaintyMs: z.number().int().nonnegative().default(50),
  note: z.string().default(""),
  enabled: z.boolean().default(true),
  /** Found automatically and not confirmed yet. Counts only after confirmation. */
  proposed: z.boolean().default(false),
  /** For suggestions: distinctness 0 … 1. */
  confidence: z.number().min(0).max(1).nullable().default(null),
  /**
   * For kind “sharp-sound”: how many sharp sounds in the recordings of the device agree on the same clock offset
   * (`votes` of the proposal in `packages/media/src/analysis/sync.ts`). `null` for other kinds and for anchors
   * suggested before migration 23, whose note has a German sentence from the analysis instead.
   */
  matchingSharpSoundCount: z.number().int().positive().nullable().default(null),
});
export type SyncAnchor = z.infer<typeof SyncAnchor>;

/** How far a diary entry is typed up: “scan” = scan only, “short” = short form, “full” = full text. */
export const DiaryEntryMode = z.enum(["scan", "short", "full"]);
export type DiaryEntryMode = z.infer<typeof DiaryEntryMode>;

/**
 * A diary entry (= „Tagebucheintrag“). Scan pages and diary entries are two different things: a diary entry consists of
 * one or more frames on one or more scan pages, a scan page can carry several diary entries.
 */
export const DiaryEntry = z.object({
  id: Id,
  sessionId: Id,
  /** Frames (= „Rahmen“) on scan pages, in reading order; position and size relative to the scan page, 0..1. */
  frames: z
    .array(
      z.object({
        sourceId: Id,
        /** Scan page (= „Scanseite“) the frame is on: the page of a PDF scan, from 0; always 0 for images. */
        scanPageIndex: z.number().int().nonnegative().default(0),
        x: z.number().min(0).max(1).default(0),
        y: z.number().min(0).max(1).default(0),
        width: z.number().min(0).max(1).default(1),
        height: z.number().min(0).max(1).default(1),
        /** Diary page number (in the notebook), entered by hand on the frame; missing = from the scan's numbering. */
        diaryPageNumber: z.number().int().nonnegative().nullable().optional(),
      }),
    )
    .default([]),
  /**
   * Noted-at time (= „Notiert um“, the time written at the entry's edge). null = not assigned yet; always null for a
   * margin note.
   */
  notedAtPlainDateTimeMs: PlainDateTimeMs.nullable(),
  /** Different lookback for this entry; null = the session's default. */
  lookbackMs: z.number().int().nonnegative().nullable().default(null),
  diaryEntryMode: DiaryEntryMode.default("scan"),
  shortText: z.string().default(""),
  fullText: z.string().default(""),
  /** Chronology or context (see Role). A context entry without a frame is a text without a scan. */
  role: Role.default("timeline"),
  contextOrder: z.number().int().nullable().default(null),
  /** Title under which a context item appears in the session transcript (“Karte 2: Standplan”); empty = location. */
  title: z.string().default(""),
  contextMade: z.string().default(""),
  /**
   * References to context items: “entry:<id>” or “source:<id>”. Targets that are not context at the moment are dormant.
   */
  contextRefs: z.array(z.string()).default([]),
  /**
   * Set for a margin note (= „Randnotiz“): the entry with a time it belongs to. A margin note has no noted-at time of
   * its own, is not on the timeline and is no context item; the session transcript shows it below its entry. null = an
   * entry of its own (see `getDiaryEntryKind`).
   */
  marginNoteOfDiaryEntryId: Id.nullable().default(null),
  /** The researcher said the entry ends on its page (= „Nein, der Eintrag endet hier“): no continuation is asked. */
  isEndConfirmed: z.boolean().default(false),
  /**
   * Whether it has been decided how much of the entry is given as text (= „abgetippt“): its entry mode was chosen or
   * its text typed. `diaryEntryMode` alone cannot say it, because “scan” is also the default of an entry nobody has
   * looked at yet. Work state only: it is not part of the export.
   */
  isTranscribed: z.boolean().default(false),
});
export type DiaryEntry = z.infer<typeof DiaryEntry>;

/**
 * Kind of a diary entry (= „Art des Eintrags“), derived from what is stored (`getDiaryEntryKind`), not stored itself.
 */
export const DiaryEntryKind = z.enum([
  /** „Mit Uhrzeit“: is on the timeline at its noted-at time (or counts as open while it has none). */
  "timed",
  /** „Kontext“: stands for itself, without a time, before the chronology (`role` “context”). */
  "context",
  /** „Randnotiz“: belongs to a diary entry with a time and is shown below it in the session transcript. */
  "marginNote",
]);
export type DiaryEntryKind = z.infer<typeof DiaryEntryKind>;

/**
 * How far a scan page can be shown turned (= „Scan um 90° drehen“), in degrees clockwise, each with the turn one more
 * press of the button gives (90° further, after 270° back to the file).
 */
export const ROTATION_DEGREES = {
  /** As in the file. */
  0: { nextRotationDegrees: 90 },
  /** Turned once clockwise: the left edge of the file is at the top. */
  90: { nextRotationDegrees: 180 },
  /** Upside down. */
  180: { nextRotationDegrees: 270 },
  /** Turned three times clockwise (once counterclockwise): the right edge of the file is at the top. */
  270: { nextRotationDegrees: 0 },
} as const satisfies Record<number, { nextRotationDegrees: number }>;

/** How far a scan page is shown turned, in degrees clockwise: a key of `ROTATION_DEGREES` (0, 90, 180 or 270). */
export type RotationDegrees = keyof typeof ROTATION_DEGREES;

export const RotationDegrees = z.custom<RotationDegrees>(
  (value) => typeof value === "number" && isRotationDegrees(value),
);

/**
 * What is entered for a scan page (= „Scanseite“): one image or one PDF page of a diary scan (`Source` of kind
 * “diary”). Stored only where something is entered; a scan page without a row has all defaults. The labels counted on
 * from `ownDiaryPageLabel` are computed in `packages/core/src/diary-page-labels.ts`.
 */
export const ScanPage = z.object({
  sourceId: Id,
  /** Image or PDF page of the scan, from 0 (always 0 for images). */
  scanPageIndex: z.number().int().nonnegative(),
  /** How the scan page is called in the notebook (“4”, “6–7”, “A1”); null = counted on from the scan page before. */
  ownDiaryPageLabel: z.string().min(1).nullable().default(null),
  /** The scan page shows a double page; null = like the scan page before (the first: no). */
  isScanSpread: z.boolean().nullable().default(null),
  /** „Auf dieser Scanseite steht kein Eintrag“: the scan page is done without a frame. */
  hasNoDiaryEntry: z.boolean().default(false),
  /**
   * „Scan um 90° drehen“: how far the scan page is shown turned, in degrees clockwise (0, 90, 180 or 270).
   * Frames stay stored in the coordinates of the file, unturned; the UI converts.
   */
  rotationDegrees: RotationDegrees.default(0),
});
export type ScanPage = z.infer<typeof ScanPage>;

/**
 * One transcript line for an audio or video source. The position in the recording is stored,
 * not the time of day: that way the line stays correct when the sync or the montage changes.
 */
export const TranscriptLine = z.object({
  id: Id,
  sourceId: Id,
  /** Position in the recording in ms from the start of the file. */
  atMediaMs: z.number().int().nonnegative(),
  /** Speaker abbreviation, e.g. “B1” or “H”; empty = not given. */
  speaker: z.string().default(""),
  text: z.string().default(""),
  /**
   * The line comes from an imported transcript and nobody has read it yet. Work state like a scroll position: not part
   * of the export and never undone (`WORK_STATE_COLUMNS` in `packages/core/src/db/history.ts`).
   */
  isUnreadImport: z.boolean().default(false),
});
export type TranscriptLine = z.infer<typeof TranscriptLine>;

/**
 * Working note on a file, e.g. “ab 12:30 noch abtippen, zwei Stimmen durcheinander”.
 * With a range (`fromMediaMs`/`toMediaMs`, position in the recording) or without (applies to the whole file).
 * Notes are work in progress, not research material: they do not go into the session transcript.
 */
export const SourceNote = z.object({
  id: Id,
  sourceId: Id,
  /** Start of the range in ms from the start of the file; null = whole file. */
  fromMediaMs: z.number().int().nonnegative().nullable().default(null),
  /** End of the range; null = only a point in time (or whole file if `fromMediaMs` is null). */
  toMediaMs: z.number().int().nonnegative().nullable().default(null),
  text: z.string().default(""),
  /** Ticked off, e.g. when the passage has been typed up in the meantime. */
  done: z.boolean().default(false),
  createdAt: z.iso.datetime(),
});
export type SourceNote = z.infer<typeof SourceNote>;

/**
 * Episode adjusted by hand: a range of a recording (ms from the start of the file) definitely belongs to an episode
 * (“include”, e.g. a loud passage in the silence) or not (“exclude”). Relative to the recording instead of the time of
 * day, so the adjustment moves along when the clocks are synced later.
 */
export const EpisodeEdit = z.object({
  id: Id,
  sourceId: Id,
  fromMediaMs: z.number().int().nonnegative(),
  toMediaMs: z.number().int().nonnegative(),
  mode: z.enum(["include", "exclude"]),
  createdAt: z.iso.datetime(),
});
export type EpisodeEdit = z.infer<typeof EpisodeEdit>;

/** Range within a file, in ms from its start (audio analysis). */
export const MediaRange = z.object({ startMediaMs: z.number().int(), endMediaMs: z.number().int() });
export type MediaRange = z.infer<typeof MediaRange>;

/**
 * Result of a source's audio analysis (cached because
 * decoding long recordings takes time). Times in ms from the start of the file.
 */
export const AudioAnalysis = z.object({
  sourceId: Id,
  /** Envelope, 1 byte per value (see @feldspur/media packEnvelope). */
  envelope: z.instanceof(Uint8Array),
  /** Envelope values per second. */
  envelopeRate: z.number().int().positive(),
  /** Grundrauschen in dBFS. */
  noiseFloorDb: z.number(),
  /** Idle gaps: ranges of long silence. They do not count towards episodes (episodes.ts). */
  idle: z.array(MediaRange),
  /** Short loud passages within the silence (voices, claps), with dB above the noise floor. */
  loudInIdle: z.array(z.object({ atMediaMs: z.number().int(), aboveFloorDb: z.number() })),
  /** Volume level in dBFS (volume.ts getVolumeLevelDb); null = nothing audible or not computed yet. */
  volumeLevelDb: z.number().nullable().default(null),
  /** Version of the analysis method; on a change it is analysed again. */
  version: z.number().int(),
  analyzedAt: z.iso.datetime(),
});
export type AudioAnalysis = z.infer<typeof AudioAnalysis>;

/** Settings of an export, as far as they change the result. */
export const ExportSettings = z.object({
  /** Export the montage video too. */
  video: z.boolean(),
  /** Edit list for DaVinci Resolve (FCPXML, `packages/media/src/montage/fcpxml.ts`). */
  resolve: z.boolean(),
  /** Mix the audio of all devices; false = only the audio of the main source. */
  mixAudio: z.boolean(),
  /** Montage in real time; false = cut by episodes (montage.ts). */
  realtime: z.boolean(),
  /** One audio track per device in the montage video (issue #122). Older exports did not know this: off. */
  deviceTracks: z.boolean().default(false),
  /** Viewer (.html) next to the montage video (issue #122). Older exports did not know it: off. */
  viewer: z.boolean().default(false),
  /** LIESMICH.html with the table for the methods section (issues #130, #149). Older exports did not know it: off. */
  readme: z.boolean().default(false),
  /** The session's change log as CSV (issue #204). Older exports did not know it: off. */
  changeLog: z.boolean().default(false),
  /** Checksum list manifest-sha256.txt (issue #204). Older exports did not know it: off. */
  manifest: z.boolean().default(false),
  /** Metadata as RO-Crate (ro-crate-metadata.json, issue #206). Older exports did not know it: off. */
  roCrate: z.boolean().default(false),
  /** Copies of the originals under Originale/ (issue #208). Older exports did not know it: off. */
  originals: z.boolean().default(false),
  /** Frame height of the montage video in pixels (issue #250). Older exports were always 1280 × 720. */
  videoHeight: z.number().int().default(720),
  /** Frames per second in the montage video (issue #250). Older exports always had 25. */
  videoFps: z.number().int().default(25),
  /** Quality level of the montage video (v0.6.0). Older exports knew only one: balanced. */
  videoQuality: z.enum(Object.keys(MONTAGE_QUALITIES) as [MontageQuality, ...MontageQuality[]]).default("balanced"),
});
export type ExportSettings = z.infer<typeof ExportSettings>;

/**
 * What the project exports by default (= „Vorgaben für die Ausgabe“): the settings of an export, plus where it goes.
 * Stored in the project file (`project_meta`) and valid for all of its sessions. `ProjectExportDefaults.parse({})` are
 * the defaults of a new project: a switch missing here is on or off as a new export wants it, while a switch missing in
 * `ExportSettings` says how an older version exported.
 */
export const ProjectExportDefaults = ExportSettings.extend({
  video: ExportSettings.shape.video.default(true),
  resolve: ExportSettings.shape.resolve.default(false),
  mixAudio: ExportSettings.shape.mixAudio.default(true),
  realtime: ExportSettings.shape.realtime.default(true),
  deviceTracks: z.boolean().default(true),
  /** Only together with `video`: the viewer plays the montage video. */
  viewer: z.boolean().default(true),
  readme: z.boolean().default(true),
  changeLog: z.boolean().default(true),
  manifest: z.boolean().default(true),
  /** The export folder; each session gets a subfolder in it. null: none chosen yet. */
  exportFolder: z.string().nullable().default(null),
  /** Language of the exported texts; there is only German so far. */
  exportLanguage: z.literal("de").default("de"),
});
export type ProjectExportDefaults = z.infer<typeof ProjectExportDefaults>;

/**
 * Fingerprint of an export, in parts, so it can be said what has changed since:
 * - content: SHA-256 over everything from the project file that goes into session transcript, variables, log and video
 * - originals: per source size and modification time of the original file at export (“missing” if it was missing)
 * - version: method of the fingerprint; a different one always counts as outdated
 * Computed and compared in `packages/media/src/export/last-export/export-state.ts`.
 */
export const ExportFingerprint = z.object({
  version: z.number().int(),
  content: z.string(),
  originals: z.record(z.string(), z.string()),
});
export type ExportFingerprint = z.infer<typeof ExportFingerprint>;

/**
 * One key per file an export may leave in the folder instead of writing it again (= „bleibt liegen“): SHA-256 over
 * everything that determines the file. null: not part of the export, or written by a version without keys; such a file
 * is written again.
 */
export const ReusableFileKeys = z.object({
  montageVideo: z.string().nullable().default(null),
  documentVariables: z.string().nullable().default(null),
  companionLog: z.string().nullable().default(null),
});
export type ReusableFileKeys = z.infer<typeof ReusableFileKeys>;

/** What the project file holds about the last export of a session into one folder. */
export const ExportRecord = z.object({
  sessionId: Id,
  exportedAt: z.iso.datetime(),
  /** Folder that was exported into. */
  folder: z.string(),
  /** File names in the folder, without path. */
  files: z.array(z.string()),
  /** Length of the montage in ms. */
  durationMs: z.number().int().nonnegative(),
  exportSettings: ExportSettings,
  fingerprint: ExportFingerprint,
  /** Montage ID of the exported state, all three blocks; empty for exports from before v0.6.0. */
  montageId: z.string().default(""),
  /** How long the export took; null for exports from before v0.6.0. */
  tookDurationMs: z.number().int().nonnegative().nullable().default(null),
  /**
   * Number of the newest step of the change log the exported state holds, 0 if there was none; every later step is not
   * in the export. null for exports from before the project file kept it.
   */
  newestExportedStepNumber: z.number().int().nonnegative().nullable().default(null),
  /** Keys of the files that can stay in the folder at the next export. */
  reusableFileKeys: ReusableFileKeys.default(ReusableFileKeys.parse({})),
  /** “size:modification time” per file name of `files` at the export; tells whether someone touched a file since. */
  fileStamps: z.record(z.string(), z.string()).default({}),
  /** The export has not (yet) been finished: `files` are those already in the folder. Never counts as current. */
  isIncomplete: z.boolean().default(false),
});
export type ExportRecord = z.infer<typeof ExportRecord>;

/** The kind of a diary entry: a margin note if it belongs to another diary entry, otherwise by its role. */
export function getDiaryEntryKind(diaryEntry: Pick<DiaryEntry, "marginNoteOfDiaryEntryId" | "role">): DiaryEntryKind {
  if (diaryEntry.marginNoteOfDiaryEntryId !== null) return "marginNote";
  return diaryEntry.role === "context" ? "context" : "timed";
}

/** Whether a number is a turn a scan page can have (a key of `ROTATION_DEGREES`). */
export function isRotationDegrees(degrees: number): degrees is RotationDegrees {
  return Object.hasOwn(ROTATION_DEGREES, degrees);
}
