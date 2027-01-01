/**
 * Devices and their clocks in the view: the state of a device's clock, anchors between recordings, fine alignment,
 * suggestions from the audio analysis and its run. The `…View` types are parts of the session's view, the `…Input`
 * types what the UI sends back.
 *
 * Part of the interface between UI and main process; overview in `apps/desktop/src/shared/api/index.ts`. Everything here must
 * be transferable via IPC (JSON-like data only).
 */
import type { DeviceClock, SourceKind } from "@feldspur/core";
import type { StampMeaning, SyncAnchor } from "@feldspur/core/model";
import type { AnchorSearchIssue } from "@feldspur/media";
import type { Precision } from "./material.ts";

export type { AnchorSearchIssue };

/** Confirmed or manually set anchor. */
export interface AnchorView {
  id: string;
  kind: SyncAnchor["kind"];
  /**
   * What the researcher noted on the anchor; empty if nothing. Anchors suggested before project file stage 23 hold the
   * German sentence the audio analysis wrote then (“3 Klatscher passen zusammen”), kept as it was.
   */
  note: string;
  /**
   * For kind “sharp-sound”: how many sharp sounds in all recordings of the device agree on the same clock offset, not
   * how many the two linked recordings have in common (`SyncAnchor.matchingSharpSoundCount`). `null` for other kinds
   * and for anchors suggested before migration 23.
   */
  matchingSharpSoundCount: number | null;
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
   * Uncertainty (±) of the match between the two points, in milliseconds: as chosen for an anchor set by hand, 20 from
   * fine alignment or a sharp sound, 50 from comparing the audio tracks. The anchor's card shows it in words.
   */
  uncertaintyMs: number;
  /** The two points, for fine alignment. */
  a: AnchorPointView;
  b: AnchorPointView;
}

/**
 * Result of “Einrasten” (snap): the best point in B for the point in A, within the search window around the previous
 * one.
 */
export interface AutomaticAlignmentResult {
  positionInBMediaMs: number;
  /** Correlation, 0 … 1. */
  score: number;
  /** Distance to the next-best position (from about 1.5 unambiguous). */
  distinctness: number;
}

/** Where fine alignment searches (`findAutomaticAlignment`): a point in A, and around which point in B how far. */
export interface AutomaticAlignmentRequest {
  aSourceId: string;
  positionInAMediaMs: number;
  bSourceId: string;
  positionInBMediaMs: number;
  /** How far before and after `positionInBMediaMs` to search. */
  searchDurationMs: number;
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
 * A device's clock as the UI shows it; `getDeviceClockState()` in the renderer's `model` reads it off the session.
 */
export interface DeviceClockState {
  kind: DeviceClockStateKind;
  /**
   * How far the device's clock runs ahead of the reference clock, in ms (negative = behind): the known offset
   * (“synced”) or the suggested one (“proposed”). Both include the whole days by which the clock's date was corrected
   * (`DeviceView.dateShiftDays`), so this is the whole difference between what the clock showed and the reference
   * clock.
   */
  aheadOfReferenceMs: number | null;
  /** How many anchors tie the device's recordings to others (“synced” only). */
  anchorCount: number;
}

/** A device in the view: everything with a clock of its own, including the state of its sync. */
export interface DeviceView {
  id: string;
  label: string;
  /** Predominant source kind, for icon and color. */
  sourceKind: SourceKind;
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
  /**
   * The anchor that sets the offset, for the basis “anchor”; null for any other. An anchor between two devices of which
   * neither is the reference says only through this whose clock it sets.
   */
  offsetAnchorId: string | null;
  sourceCount: number;
  /** Does a file of the device carry a timestamp marked as UTC? Then the setting exists. */
  hasUTCStamps: boolean;
  /** How many of the device's sources carry a confirmation (“geprüft”, checked). */
  checkedCount: number;
  /** Convert timestamps marked as UTC (true) or read them as local time (false). */
  timestampsAreUTC: boolean;
  /** Time zone the device clock is set to; null = as the session. */
  timeZone: string | null;
  /** Days added to everything the device clock shows because it was set to a wrong day; 0 = none. */
  dateShiftDays: number;
  /** What the creation time of the device's recordings means, as settled; “auto” = by file names and overlaps. */
  stampMeaning: StampMeaning;
  /**
   * How the creation time of the device's recordings is read right now: “end” if their evidence is placed at the end of
   * the file, “start” if at the start; null if the device has no recording with such a time.
   */
  detectedStampMeaning: Exclude<StampMeaning, "auto"> | null;
}

/**
 * Anchor suggestion from the audio analysis (sharp sounds or similar audio tracks) that has not been accepted yet. `a`
 * is the point in the reference recording (`referenceLabel`), `b` the one in the recording whose device would be
 * synced.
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
  /** ± how exactly the two points show the same moment, in milliseconds (as `AnchorView.uncertaintyMs`). */
  uncertaintyMs: number;
  deviceId: string | null;
  deviceLabel: string;
  a: AnchorPointView;
  b: AnchorPointView;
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

/** One of the two points of an anchor: point `atMediaMs` (from the start of the file) in a source. */
interface AnchorPointView {
  sourceId: string;
  atMediaMs: number;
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

/** The state of a device's clock: a key of `DEVICE_CLOCK_STATES`. */
type DeviceClockStateKind = keyof typeof DEVICE_CLOCK_STATES;
