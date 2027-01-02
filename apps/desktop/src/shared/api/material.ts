/**
 * Room “Material”: sources, time evidence and decisions, volume, what an image is, times entered by hand, collecting.
 * Devices, their clocks and anchors are in `clocks.ts`, the originals and their checks in `originals.ts`.
 * The `…View` types are the parts of the view, the `…Input` types what the UI sends back.
 *
 * Times: fields ending in `…Ms` are milliseconds. Points on the timeline (fields ending in `…PlainDateTimeMs`) are the
 * date and time at the session's place (`PlainDateTimeMs`,
 * `packages/core/src/time.ts`); points in a recording (`…MediaMs`) count from the start of the file.
 *
 * Part of the interface between UI and main process; overview in `apps/desktop/src/shared/api/index.ts`. Everything here must
 * be transferable via IPC (JSON-like data only).
 */
import type { NativeTextKey } from "../native-texts.ts";
import type {
  ConflictCause,
  ConflictSeverity,
  ConflictSummary,
  EvidenceComparison,
  VolumeSetting,
  PlacementBasis,
  PlacementStatus,
  SourceKind,
} from "@feldspur/core";
import type { EvidenceClock, EvidenceKind, Role } from "@feldspur/core/model";
import type { FileState, ScanProgress } from "@feldspur/media";
import { toMilliseconds } from "@feldspur/core/time";

export type { ScanTally } from "@feldspur/media";

/**
 * A source (`Source`) in the view: the file with its computed position on the timeline, all time evidence
 * (`TimeEvidence`) and everything the list, timeline and sidebar show about it.
 */
export interface SourceView {
  id: string;
  /** Short label, e.g. “V-01”. */
  label: string;
  sourceKind: SourceKind;
  /** Further image of a page or a photo stack: id of its main image; null = stands for itself. */
  mainImageId: string | null;
  /** Ids of the further images of this page or photo stack. */
  furtherImageIds: string[];
  /** Follow-up recording: id of the recording this one continues; null = none. */
  continuesSourceId: string | null;
  fileName: string;
  deviceId: string | null;
  deviceLabel: string;
  personName: string;
  /**
   * What the position rests on: the kind of the time evidence used, “diary” (noted-at times of its entries), “follows”
   * (follow-up recording, see `continuesSourceId`) or “mainImage” (further image of a page or a photo stack, see
   * `mainImageId`); null = no position yet. The UI writes the sentence.
   */
  placementBasisKind: PlacementBasis["kind"] | null;
  /** Position on the timeline; null = no time yet. Computed, never stored. */
  startPlainDateTimeMs: number | null;
  endPlainDateTimeMs: number | null;
  /** Applied correction of the device clock: the negative of the device's offset; 0 without correction. */
  correctionMs: number;
  /**
   * Which clock the position's time comes from (`Placement.clock`, `packages/core/src/resolve.ts`): "device" = what the
   * device's clock showed, corrected by its offset, so the file moves when the clock is synced again; "reference" = a
   * time that already is reference time (entered, announced, from an anchor, a diary note), which a new offset leaves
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
  /**
   * Width and height of a video's picture as the file stores it, so without the turn a phone held upright adds; null
   * where they are not known, also for every photo and scan (collecting does not read them there).
   */
  pictureSize: PictureSize | null;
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
  /** What an image file shows, in words (“Bildbeschreibung”); empty = none. */
  imageDescription: string;
  /** Image that can be shown as a preview (photo, scan). */
  previewable: boolean;
  /** PDF file (scan), displayed with pdf.js. */
  isPDF: boolean;
  placementStatus: SourcePlacementStatus;
  /** Role of the source itself (diary pages: always “timeline”; they become context through their entries). */
  role: Role;
  /** Diary pages: this many entries the page has in total. */
  diaryEntryCount: number;
  /** Conflicts between the time evidence and whether they are resolved. */
  conflict: ConflictSummary;
  /** Decision (“geprüft”, checked, evidence) if the position rests on it. */
  decision: DecisionView | null;
  /** Volume: setting, measurement and applied gain (audio/video only). */
  volume: VolumeView | null;
}

/** Width and height of a picture. */
export interface PictureSize {
  widthPx: number;
  heightPx: number;
}

/** A deliberate decision or confirmation of the position, as shown in the sidebar. */
export interface DecisionView {
  /** Id of the “geprüft” (checked) evidence (for withdrawing). */
  evidenceId: string;
  /** null for older confirmations without a stored state. */
  at: string | null;
  reason: string;
  placementBasisKind: string;
  placementBasisId: string | null;
}

/** Similar conflicts of several files of one device (e.g. a whole camera set wrong). */
export interface ConflictGroupView {
  key: string;
  deviceId: string;
  deviceLabel: string;
  /** Kind of the evidence used and of the contradicting evidence. */
  placementBasisKind: string;
  otherEvidenceKind: string;
  sourceIds: string[];
  /** Typical deviation (that of the first file). */
  differenceMs: number;
  severity: ConflictSeverity;
  cause: ConflictCause | null;
}

/** The volume of an audio or video source as the UI shows it: the setting, the measurement and what follows. */
export interface VolumeView {
  /** What the person set; sent back as a whole when it changes (`setVolumeSetting`). */
  volumeSetting: VolumeSetting;
  /** Measured volume level in dBFS; `null` for a silent source and while nothing is measured. */
  volumeLevelDb: number | null;
  /** Whether the audio analysis has measured the source at all. */
  isVolumeLevelMeasured: boolean;
  /** Gain currently applied (when listening and in the montage video). */
  appliedGainDb: number;
}

/**
 * How far “Alle Dateien messen” (`measureVolumeLevels`) has come: the main process says it before each file and once
 * all are done (`onVolumeLevelsMeasurement`).
 */
export interface VolumeLevelsMeasurement {
  /** The session whose recordings are measured. */
  sessionId: string;
  /** How many recordings are done, of how many. */
  done: number;
  total: number;
  /** The file being measured; empty once all are done. */
  fileName: string;
}

/** Decision on conflicting time evidence (`decidePlacement`). */
export interface DecideInput {
  sourceId: string;
  /** Evidence that should apply; null = confirm the current position. */
  evidenceId: string | null;
  /** Position that was seen; if it has moved, nothing is stored. */
  expectedStartPlainDateTimeMs: number;
  reason: string;
}

/** The same decision for several files (`decideMany`): for each file its evidence of kind `evidenceKind` applies. */
export interface DecideManyInput {
  sourceIds: string[];
  evidenceKind: EvidenceKind;
  reason: string;
}

/** A time evidence (`TimeEvidence`) of a source in the view. */
export interface EvidenceView {
  id: string;
  /** Where the time comes from; “checked” is „geprüft“ in the UI. */
  evidenceKind: EvidenceKind;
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
  /** Date and time it states; for one read off the device's clock, as the device showed it. */
  observedPlainDateTimeMs: number;
  /** How far the device's clock runs ahead (negative: behind); 0 for a time not read off it, or while it is unsynced. */
  deviceClockOffsetMs: number;
  /**
   * Comparison with the position used; null for sources without a comparison of their own (follow-up recording, part of
   * a page).
   */
  compare: EvidenceComparison | null;
}

/**
 * Time of day entered by hand (“manual”) or announced time of day (“spoken”) as new time evidence (`addTimeEvidence`).
 */
export interface TimeEvidenceInput {
  sourceId: string;
  evidenceKind: Extract<EvidenceKind, "manual" | "spoken">;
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

/**
 * State of a source in the UI: as in the time resolution (certain, check, without time), plus “context” = deliberately
 * without a time of day, listed before the chronology (issue #108). Context is not an open issue.
 */
// union: the states of the time resolution (`PlacementStatus`), plus the one state only the view knows
type SourcePlacementStatus = PlacementStatus | "context";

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

/**
 * How precise a time of day entered by hand is: per level the ± uncertainty in milliseconds that the time evidence
 * keeps (`EvidenceView.uncertaintyMs`, `AnchorView.uncertaintyMs`).
 */
export const PRECISION_UNCERTAINTY_MS = {
  /** To the second: read off a clock that shows seconds, or a mark set while listening. */
  exact: toMilliseconds({ seconds: 1 }),
  /** To the minute. */
  approx: toMilliseconds({ minutes: 1 }),
  /** Within five minutes. */
  near: toMilliseconds({ minutes: 5 }),
  /** Within a quarter of an hour. */
  rough: toMilliseconds({ minutes: 15 }),
} as const satisfies Record<string, number>;

/** Precision of a manual entry: the keys of `PRECISION_UNCERTAINTY_MS`. */
export type Precision = keyof typeof PRECISION_UNCERTAINTY_MS;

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
