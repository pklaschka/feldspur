/**
 * Room “Material”: sources and devices, time evidence, anchors and sync, volume, collecting and checking the originals.
 * The `…View` types are the parts of the view, the `…Input` types what the UI sends back.
 *
 * Times: fields ending in `…Ms` are milliseconds. Points on the timeline (fields ending in `…PlainDateTimeMs`) are the
 * date and time at the session's place (`PlainDateTimeMs`,
 * `packages/core/src/time.ts`); points in a recording (`…MediaMs`) count from the start of the file.
 *
 * Part of the interface between UI and main process; overview in `apps/desktop/src/shared/api.ts`. Everything here must
 * be transferable via IPC (JSON-like data only).
 */
import type { NativeTextKey } from "../native-texts.ts";
import type {
  ConflictCause,
  ConflictSeverity,
  ConflictSummary,
  DeviceClock,
  EvidenceComparison,
  VolumeSetting,
  PlacementBasis,
  PlacementStatus,
  SourceKind,
} from "@feldspur/core";
import type { EvidenceClock, EvidenceKind, Role, StampMeaning, SyncAnchor } from "@feldspur/core/model";
import type { FileCheck, FileState, Mismatch, ScanProgress } from "@feldspur/media";
import { toMilliseconds } from "@feldspur/core/time";

/**
 * State of a source in the UI: as in the time resolution (certain, check, without time), plus “context” = deliberately
 * without a time of day, stands before the chronology (issue #108). Context is not an open issue.
 */
// union: the states of the time resolution (`PlacementStatus`), plus the one state only the view knows
type SourceStatus = PlacementStatus | "context";

/**
 * A source (`Source`) in the view: the file with its computed position on the timeline, all time evidence
 * (`TimeEvidence`) and everything the list, timeline and sidebar show about it.
 */
export interface SourceView {
  id: string;
  /** Short label, e.g. “V-01”. */
  label: string;
  kind: SourceKind;
  /** Further image of a page: id of the main source. */
  partOf: string | null;
  /** Ids of the further images of this page. */
  parts: string[];
  /** Follow-up recording: id of the recording this one continues; null = none. */
  continuesSourceId: string | null;
  fileName: string;
  deviceId: string | null;
  deviceLabel: string;
  personName: string;
  /**
   * What the position rests on: the kind of the time evidence used, “diary” (margin note), “follows” (follow-up
   * recording, see `continuesSourceId`) or “part” (further image of a page, see `partOf`); null = no position yet. The
   * UI writes the sentence.
   */
  basisKind: PlacementBasis["kind"] | null;
  /** Position on the timeline; null = no time yet. Computed, never stored. */
  startPlainDateTimeMs: number | null;
  endPlainDateTimeMs: number | null;
  /** Applied correction of the device clock: the negative of the device's offset; 0 without correction. */
  correctionMs: number;
  /**
   * Which clock the position's time comes from (`Placement.clock`, `packages/core/src/resolve.ts`): "device" = what the
   * device's clock showed, corrected by its offset, so the file moves when the clock is synced anew; "true" = a time
   * that already is reference time (entered, announced, from an anchor, a diary note), which a new offset leaves
   * where it is. null = no position yet.
   */
  placementClock: EvidenceClock | null;
  /**
   * What the device's clock showed at the start of the file, by its best switched-on evidence from that clock
   * (`findDeviceClockEvidence`; reading, time zone and date correction applied, offset not), whatever the position
   * rests on. Syncing the clock measures against this same value. null = the file carries no switched-on time of its
   * device's clock, so it cannot sync it.
   */
  deviceClockStartPlainDateTimeMs: number | null;
  durationMs: number | null;
  sizeBytes: number;
  sha256: string;
  originalPath: string;
  /** State of the original file (quick check: present, size, checksum already computed). The UI writes the words. */
  file: FileState;
  /** ± uncertainty of the position in ms. */
  uncertaintyMs: number | null;
  /** All time evidence, the chosen one first. */
  evidence: EvidenceView[];
  /** Was the source's audio track analysed (“Vorschläge aus den Tonspuren suchen”)? Always false without sound. */
  hasAudioAnalysis: boolean;
  /** Idle gaps in real time (audio/video only, after analysis). */
  idle: { startPlainDateTimeMs: number; endPlainDateTimeMs: number }[];
  /** Loud spots within idle gaps, real time. */
  loudAtPlainDateTimeMs: number[];
  /** Image that can be shown as a preview (photo, scan). */
  previewable: boolean;
  /** PDF file (scan), displayed with pdf.js. */
  isPdf: boolean;
  /** Diary: notebook page number for the (first) image; null = not numbered. */
  firstPage: number | null;
  /** Diary: every image shows a double page. */
  pageSpread: boolean;
  status: SourceStatus;
  /** Role of the source itself (diary pages: always “timeline”; they become context through their entries). */
  role: Role;
  /** Diary pages: this many entries the page has in total. */
  entryCount: number;
  /** Conflicts between the time evidence and whether they are resolved. */
  conflict: ConflictSummary;
  /** Decision (“geprüft”, checked, evidence) if the position rests on it. */
  decision: DecisionView | null;
  /** Volume: setting, measurement and applied gain (audio/video only). */
  volume: VolumeView | null;
}

/** A deliberate decision or confirmation of the position, as shown in the sidebar. */
export interface DecisionView {
  /** Id of the “geprüft” (checked) evidence (for withdrawing). */
  evidenceId: string;
  /** null for older confirmations without a stored state. */
  at: string | null;
  reason: string;
  basisKind: string;
  basisId: string | null;
}

/** Similar conflicts of several files of one device (e.g. a whole camera set wrong). */
export interface ConflictGroupView {
  key: string;
  deviceId: string;
  deviceLabel: string;
  /** Kind of the evidence used and of the contradicting evidence. */
  usedKind: string;
  otherKind: string;
  sourceIds: string[];
  /** Typical deviation (that of the first file). */
  differenceMs: number;
  severity: ConflictSeverity;
  cause: ConflictCause | null;
}

/** The volume of an audio or video source as the UI shows it: the setting, the measurement and what follows. */
export interface VolumeView {
  /** What the person set; sent back as a whole when it changes (`setVolumeSetting`). */
  setting: VolumeSetting;
  /** Measured volume level in dBFS; `null` for a silent source and while nothing is measured. */
  volumeLevelDb: number | null;
  /** Whether the audio analysis has measured the source at all. */
  isVolumeLevelMeasured: boolean;
  /** Gain currently applied (when listening and in the montage video). */
  appliedGainDb: number;
}

/** Decision on conflicting time evidence (`decidePlacement`). */
export interface DecideInput {
  sourceId: string;
  /** Evidence that should apply; null = confirm the position as it stands. */
  evidenceId: string | null;
  /** Position that was seen; if it has moved, nothing is stored. */
  expectedStartPlainDateTimeMs: number;
  reason: string;
}

/** The same decision for several files (`decideMany`): for each file its evidence of kind `kind` applies. */
export interface DecideManyInput {
  sourceIds: string[];
  kind: EvidenceKind;
  reason: string;
}

/** A time evidence (`TimeEvidence`) of a source in the view. */
export interface EvidenceView {
  id: string;
  /** Where the time comes from; “checked” is „geprüft“ in the UI. */
  kind: EvidenceKind;
  /** Raw value as read or entered. */
  raw: string;
  /** The position rests on this evidence. */
  chosen: boolean;
  enabled: boolean;
  /** Entered by hand (deletable). */
  own: boolean;
  /** Derived from an anchor, not stored. */
  derived: boolean;
  uncertaintyMs: number;
  /**
   * Comparison with the position used; null for sources without a comparison of their own (follow-up recording, part of
   * a page).
   */
  compare: EvidenceComparison | null;
}

/** Confirmed or manually set anchor. */
export interface AnchorView {
  id: string;
  kind: SyncAnchor["kind"];
  note: string;
  /** How far the anchor contradicts the other time evidence; null = it agrees. */
  conflictDifferenceMs: number | null;
  /**
   * How far the clock of the device the anchor sets is off by this anchor alone: what that clock showed at its point
   * minus the time of the other point. With several anchors for one device this differs from the device's
   * `offsetMs`, which only one of them sets. `null` when the other point has no place or the device's file shows no
   * time of its clock.
   */
  anchorOffsetMs: number | null;
  /**
   * ± how exactly the two points show the same moment, in milliseconds: as chosen when the anchor was set by hand, 20
   * for one from fine alignment or a clap, 50 for one from the audio tracks. The card of the anchor says it in words.
   */
  uncertaintyMs: number;
  /** The two points, for fine alignment. */
  a: AnchorPointView;
  b: AnchorPointView;
}

/** One of the two points of an anchor: point `atMediaMs` (from the start of the file) in a source. */
interface AnchorPointView {
  sourceId: string;
  atMediaMs: number;
}

/**
 * Result of “Einrasten” (snap): the best point in B for the point in A, within the search window around the previous
 * one.
 */
export interface AlignResult {
  positionInBMediaMs: number;
  /** Correlation, 0 … 1. */
  score: number;
  /** Distance to the next-best position (from about 1.5 unambiguous). */
  distinctness: number;
}

/** Where fine alignment searches (`alignRefine`): a point in A, and around which point in B how far. */
export interface AlignRefineInput {
  aSourceId: string;
  positionInAMediaMs: number;
  bSourceId: string;
  positionInBMediaMs: number;
  /** How far before and after `positionInBMediaMs` to search. */
  searchDurationMs: number;
}

/**
 * The kinds of source an image can be, switched by hand (`setSourceKind`, `setSourcesKind`); each a `SourceKind` of
 * `@feldspur/core`.
 */
export const IMAGE_KINDS = {
  /** A photo taken in the field. */
  photo: true,
  /** A scan or photo of a page of the field diary. */
  diary: true,
} as const satisfies Partial<Record<SourceKind, true>>;

/** What an image is: a key of `IMAGE_KINDS`. */
export type ImageKind = keyof typeof IMAGE_KINDS;

/** How precise a time of day entered by hand is: ± in ms per level. */
export const PRECISION_MS = {
  /** To the second: read off a clock that shows seconds, or a mark set while listening. */
  exact: toMilliseconds({ seconds: 1 }),
  /** To the minute. */
  approx: toMilliseconds({ minutes: 1 }),
  /** Within five minutes. */
  near: toMilliseconds({ minutes: 5 }),
  /** Within a quarter of an hour. */
  rough: toMilliseconds({ minutes: 15 }),
} as const satisfies Record<string, number>;

/** Precision of a manual entry: the keys of `PRECISION_MS`. */
export type Precision = keyof typeof PRECISION_MS;

/** Where a time of day entered by hand comes from; the accompanying log says so. */
export const TIME_ORIGIN = {
  /** Estimated from memory or from what the file shows. */
  estimated: "estimated",
  /** Read off a clock, for example one visible in the picture. */
  read: "read",
  /** Taken from the field diary. */
  diary: "diary",
} as const satisfies Record<string, string>;

/** Origin of a manual entry: the keys of `TIME_ORIGIN`. */
export type TimeOrigin = keyof typeof TIME_ORIGIN;

/**
 * Time of day entered by hand (“manual”) or announced time of day (“spoken”) as new time evidence (`addTimeEvidence`).
 */
export interface TimeEvidenceInput {
  sourceId: string;
  kind: Extract<EvidenceKind, "manual" | "spoken">;
  /** "10:15" or "10:15:30" */
  plainTimeString: string;
  /** Point in the recording, "3:20"; empty = start. */
  atMediaPosition: string;
  precision: Precision;
  /** Only for "manual": where the person knows the time from. Without it the log says only “Von Hand”. */
  origin?: TimeOrigin;
  note: string;
  /**
   * Only for "manual": set the device's clock accordingly, so all other files of the device move along (offset = device
   * clock of this file minus entered time).
   */
  syncDevice?: boolean;
}

/**
 * Manual anchor: point `aAtMediaPosition` in A is the same moment as `bAtMediaPosition` in B (points as text, e.g.
 * “3:20”).
 */
export interface AnchorInput {
  /** Precision in ms instead of the level (fine alignment: a few ms). */
  uncertaintyMs?: number;
  aSourceId: string;
  aAtMediaPosition: string;
  bSourceId: string;
  bAtMediaPosition: string;
  precision: Precision;
  note: string;
}

/**
 * What a device's head says about its clock. This list is the source of `DeviceClockStateKind`; the words
 * are written where the state is shown.
 */
const DEVICE_CLOCK_STATES = {
  /** The session's reference clock: all others are measured against it. */
  reference: true,
  /** The offset from the reference clock is known. */
  synced: true,
  /** Not synced yet, but the audio analysis suggests an offset. */
  proposed: true,
  /** Has a clock of its own and no offset yet. */
  unsynced: true,
  /** Needs no sync: a diary, notes, or only context. */
  none: true,
} as const satisfies Record<string, true>;

/** How a device's clock stands: a key of `DEVICE_CLOCK_STATES`. */
type DeviceClockStateKind = keyof typeof DEVICE_CLOCK_STATES;

/**
 * A device's clock as the UI shows it; `getDeviceClockState()` in the renderer's `platform` reads it off the session.
 */
export interface DeviceClockState {
  kind: DeviceClockStateKind;
  /**
   * How far the device's clock runs ahead of the reference clock, in ms (negative = behind): the known offset
   * (“synced”) or the suggested one (“proposed”). Both include the whole days by which the clock's date was corrected
   * (`DeviceView.dateShiftDays`), so this is how far what the clock showed lies from the reference clock.
   */
  aheadOfReferenceMs: number | null;
  /** How many anchors tie the device's recordings to others (“synced” only). */
  anchors: number;
}

/** A device in the view: everything with a clock of its own, including the state of its sync. */
export interface DeviceView {
  id: string;
  label: string;
  /** Predominant source kind, for icon and colour. */
  kind: SourceKind;
  /** The researcher who carried the device; null if nobody is named. */
  personId: string | null;
  personName: string;
  /** The researcher's short label (“TB”); empty if nobody is named. */
  personShort: string;
  /** Reference clock of the session. */
  isReference: boolean;
  /** Offset from the reference clock; positive = runs ahead, null = unknown. */
  offsetMs: number | null;
  /** What the offset follows from (anchor, manual entry …). */
  offsetBasis: DeviceClock["basis"];
  sourceCount: number;
  /** Does a file of the device carry a timestamp marked as UTC? Then the setting exists. */
  hasUtcStamps: boolean;
  /** How many of the device's sources carry a confirmation (“geprüft”, checked). */
  checkedCount: number;
  /** Convert timestamps marked as UTC (true) or read them as local time (false). */
  timestampsAreUtc: boolean;
  /** Time zone the device clock is set to; null = as the session. */
  timeZone: string | null;
  /** Days added to everything the device clock shows because it stood on a wrong day; 0 = none. */
  dateShiftDays: number;
  /** What the creation time of the device's recordings means, as settled; “auto” = by file names and overlaps. */
  stampMeaning: StampMeaning;
  /**
   * How the creation time of the device's recordings is read right now: “end” if their evidence lies at the end of
   * the file, “start” if at the start; null if the device has no recording with such a time.
   */
  detectedStampMeaning: Exclude<StampMeaning, "auto"> | null;
}

/**
 * Anchor suggestion from the audio analysis (clap, same sound), not accepted yet. `a` is the point in the reference
 * recording (`referenceLabel`), `b` the one in the recording whose device would be synced.
 */
export interface ProposalView {
  anchorId: string;
  fileName: string;
  referenceLabel: string;
  note: string;
  /** Confidence of the analysis; higher is more certain, null = not given. */
  confidence: number | null;
  /** Resulting offset of the device in ms; the UI writes it (“+2:47”). null = not known. */
  anchorOffsetMs: number | null;
  deviceId: string | null;
  deviceLabel: string;
  a: AnchorPointView;
  b: AnchorPointView;
}

export type { ScanTally, Mismatch } from "@feldspur/media";

/**
 * What the dialog for collecting lets choose, each with the native text that titles its window
 * (`shared/native-texts.ts`). This list is the source of `PickKind`.
 */
export const PICK_KINDS = {
  /** Single files, several at once. */
  files: "collectFiles",
  /** Whole folders; everything inside is collected. */
  folders: "collectFolders",
} as const satisfies Record<string, NativeTextKey>;

/** What the dialog for collecting lets choose: a key of `PICK_KINDS`. */
export type PickKind = keyof typeof PICK_KINDS;

/**
 * The collecting run in the main process. The main process says it in full whenever it changes
 * (`onCollecting`) and on request (`getCollecting`); at most one runs at a time.
 */
export interface Collecting {
  /** The session the files go to. */
  sessionId: string;
  /** How far reading has come (see `ScanProgress` in `@feldspur/media`); `null` until the first file is found. */
  progress: ScanProgress | null;
  /** “Abbrechen” was asked for; it is over once reading has stopped. */
  cancelling: boolean;
}

/** Result of a full check of the originals (existence, size, SHA-256). */
export interface OriginalsCheck {
  checks: FileCheck[];
  /** Source ids without which the export does not work (missing, unreadable). */
  blocking: string[];
  /** Source ids with findings that do not prevent the export (changed, missing but not needed). */
  warnings: string[];
}

/** Result of searching a folder for missing originals. */
export interface OriginalsSearch {
  relinked: { label: string; path: string }[];
  /** Files with the same name that do not match. */
  rejected: { label: string; path: string; reason: Mismatch }[];
  /** Short labels of the sources that are still missing. */
  stillMissing: string[];
  /** How many files the search looked at. */
  scannedCount: number;
  truncated: boolean;
}

/** A source whose original is not at its place or changed, as the page “Originaldateien” lists it. */
export interface OriginalAtRisk {
  sourceId: string;
  sessionId: string;
  label: string;
  fileName: string;
  /** `missing` also covers files Feldspur may not read: either way it does not get at them. */
  state: Extract<FileState, "missing" | "changed">;
  /** Why, as far as known; the quick check only knows a different size, the full one also the checksum. */
  mismatch: Mismatch | null;
}

/** A folder in which originals of the project lie, with how they stand. */
export interface OriginalsFolder {
  /** The folder's path as stored at collecting (or at the last relinking). */
  dir: string;
  /** Ids of the sessions whose files lie here, in the order of the sessions. */
  sessionIds: string[];
  /** Files in the folder. */
  fileCount: number;
  /** Of them, not found or not readable. */
  missingCount: number;
  /** Of them, there but no longer the file from collecting. */
  changedCount: number;
  /** Of them, there with the right size, but not yet compared by checksum in this run of the app. */
  uncheckedCount: number;
}

/** The originals of the whole project, for the page “Originaldateien” in “Projekt und Datensatz”. */
export interface ProjectOriginals {
  /** All sources of the project. */
  total: number;
  /** The folders, sorted by path. */
  folders: OriginalsFolder[];
  /** Every source whose original is missing, unreadable or has changed, in the order of sessions and labels. */
  atRisk: OriginalAtRisk[];
  /** When every original was last read in full in this run of the app (ISO time); `null`: not yet. */
  checkedAt: string | null;
}

export type { FolderCheck } from "@feldspur/media";

/** Progress of “Ordner prüfen…” (check folder) in bytes (`onFolderCheckProgress`, issue #208). */
export interface FolderCheckProgress {
  done: number;
  total: number;
}

/**
 * An audio analysis that runs (“Vorschläge aus den Tonspuren suchen”). The main process holds it and says it in full
 * whenever it changes (`onAnalysisRun`, `getAnalysisRun`); at most one runs at a time.
 */
export interface AnalysisRun {
  /** The session whose audio tracks are analysed. */
  sessionId: string;
  /** How many audio tracks are done, of how many. `total` is 0 until the first report. */
  done: number;
  total: number;
  /** The file in hand; empty until the first report. */
  fileName: string;
  /** “Abbrechen” was asked for; it is over once the file in hand is left. */
  cancelling: boolean;
}

/**
 * A check or search of originals that runs. The main process holds it and says it in full whenever it changes
 * (`onFileCheckRun`, `getFileCheckRun`); at most one runs at a time.
 */
export interface FileCheckRun {
  /** The session whose originals are meant; `null` for the whole project (page “Originaldateien”). */
  sessionId: string | null;
  /** What runs: `check` reads every original again, `search` looks in a chosen folder for those not at their place. */
  task: FileCheckProgress["phase"];
  /** The last progress; `null` until the first report. */
  progress: FileCheckProgress | null;
  /** “Abbrechen” was asked for; it is over once reading has stopped. */
  cancelling: boolean;
}

/** What a check or search of the originals is doing right now (`FileCheckProgress.phase`). */
const FILE_CHECK_PHASES = {
  /** Reading files in full and comparing their checksums. */
  checking: true,
  /** Looking through a chosen folder for candidates; a search then reads them (`checking`). */
  searching: true,
} as const satisfies Record<string, true>;

/** A key of `FILE_CHECK_PHASES`. */
export type FileCheckPhase = keyof typeof FILE_CHECK_PHASES;

/** How far a check or search of the originals has come (`FileCheckRun.progress`). */
export interface FileCheckProgress {
  /** A check only reads (`checking`); a search first looks through the folder (`showSearch`), then reads. */
  phase: FileCheckPhase;
  done: number;
  /** 0 = unknown (when searching a folder). */
  total: number;
  fileName: string;
}
