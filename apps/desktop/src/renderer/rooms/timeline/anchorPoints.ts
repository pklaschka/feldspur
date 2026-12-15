/**
 * Setting an anchor by hand (“Anker setzen”): which files of a device can carry the first point, which recordings know
 * the time of the moment, how far the device's clock is off if the two points show the same moment, and how the two
 * points are handed to the main process.
 */
import { toMilliseconds } from "@feldspur/core/time";
import type { AnchorInput, SessionView, SourceRow } from "../../../shared/api.ts";

/** A point in a file: the file and how far into it, from its start. A photo has only the point 0. */
export interface AnchorPoint {
  source: SourceRow;
  atMediaMs: number;
}

/** How exactly the two points show the same moment: ± in ms per choice, the most exact first. */
export const ANCHOR_PRECISION_MS = {
  /** On the second: a clap, a door, a word. */
  second: toMilliseconds({ seconds: 1 }),
  /** Within five seconds. */
  fiveSeconds: toMilliseconds({ seconds: 5 }),
  /** Within half a minute: the same scene, no sharp moment. */
  halfMinute: toMilliseconds({ seconds: 30 }),
} as const satisfies Record<string, number>;

/** How exactly an anchor set by hand hits the moment: the keys of `ANCHOR_PRECISION_MS`. */
export type AnchorPrecision = keyof typeof ANCHOR_PRECISION_MS;

/** Kinds of files that run in time, so a point in them can be searched. */
const RECORDING_KINDS: ReadonlySet<SourceRow["kind"]> = new Set(["audio", "video"]);

/** Whether a file runs in time (a recording) rather than showing one moment (a photo). */
export function isRecording(source: SourceRow): boolean {
  return RECORDING_KINDS.has(source.kind);
}

/**
 * The files of a device in which the first point can be shown: those that lie on the axis by the device's clock, in the
 * order of the axis. Further images of a page do not count.
 */
export function findDeviceClockFiles(view: Pick<SessionView, "rows">, deviceId: string): SourceRow[] {
  return view.rows
    .filter((source) => source.deviceId === deviceId && source.hasDeviceClock && source.partOf === null)
    .filter((source) => source.startPlainDateTimeMs !== null)
    .sort((a, b) => (a.startPlainDateTimeMs ?? 0) - (b.startPlainDateTimeMs ?? 0));
}

/**
 * The recordings in which the same moment can be found with a known time: those of other devices whose clock is the
 * reference or already synced, in the order of the axis.
 */
export function findReferenceRecordings(view: Pick<SessionView, "rows" | "devices">, deviceId: string): SourceRow[] {
  const syncedDeviceIds = new Set(
    view.devices
      .filter((device) => device.id !== deviceId && (device.isReference || device.offsetMs !== null))
      .map((device) => device.id),
  );
  return view.rows
    .filter((source) => isRecording(source) && source.deviceId !== null && syncedDeviceIds.has(source.deviceId))
    .filter((source) => source.startPlainDateTimeMs !== null)
    .sort((a, b) => (a.startPlainDateTimeMs ?? 0) - (b.startPlainDateTimeMs ?? 0));
}

/** What the device's clock showed at a point in one of its files: where the file lies, without the clock's correction. */
export function getDeviceClockPlainDateTimeMs(deviceClockPoint: AnchorPoint): number {
  return (
    (deviceClockPoint.source.startPlainDateTimeMs ?? 0) -
    deviceClockPoint.source.correctionMs +
    deviceClockPoint.atMediaMs
  );
}

/** The time of a point in a recording whose clock is known. */
export function getReferencePlainDateTimeMs(referencePoint: AnchorPoint): number {
  return (referencePoint.source.startPlainDateTimeMs ?? 0) + referencePoint.atMediaMs;
}

/**
 * How far the device's clock is off if the two points show the same moment: what the clock showed minus the time
 * it was. Positive: the clock runs ahead.
 */
export function getAnchorOffsetMs(deviceClockPoint: AnchorPoint, referencePoint: AnchorPoint): number {
  return getDeviceClockPlainDateTimeMs(deviceClockPoint) - getReferencePlainDateTimeMs(referencePoint);
}

/**
 * Where the search for the moment starts: the recording that ran at the time the device's clock shows for the point,
 * at that time; else the first recording, at its start.
 *
 * @returns `null` when there is no recording with a known time.
 */
export function findLikelyReferencePoint(
  deviceClockPoint: AnchorPoint,
  recordings: readonly SourceRow[],
): AnchorPoint | null {
  const deviceClockPlainDateTimeMs = getDeviceClockPlainDateTimeMs(deviceClockPoint);
  const runningRecording = recordings.find(
    (source) =>
      (source.startPlainDateTimeMs ?? 0) <= deviceClockPlainDateTimeMs &&
      deviceClockPlainDateTimeMs <= (source.endPlainDateTimeMs ?? 0),
  );
  if (runningRecording)
    return {
      source: runningRecording,
      atMediaMs: deviceClockPlainDateTimeMs - (runningRecording.startPlainDateTimeMs ?? 0),
    };
  const firstRecording = recordings[0];
  return firstRecording ? { source: firstRecording, atMediaMs: 0 } : null;
}

/**
 * A point in a file as the main process reads it back (`parseMediaPos`): seconds with thousandths. Whole digits alone
 * would be read as m:ss there (“320” is 3:20), so the point always carries its decimal point.
 */
export function toMediaPosition(atMediaMs: number): string {
  return (Math.max(0, Math.round(atMediaMs)) / 1000).toFixed(3);
}

/**
 * The anchor that ties the two points, as the main process takes it: the recording with the known time first, as with
 * the suggestions from the audio tracks.
 */
export function toAnchorInput(
  deviceClockPoint: AnchorPoint,
  referencePoint: AnchorPoint,
  anchorPrecision: AnchorPrecision,
  note: string,
): AnchorInput {
  return {
    aSourceId: referencePoint.source.id,
    aAt: toMediaPosition(referencePoint.atMediaMs),
    bSourceId: deviceClockPoint.source.id,
    bAt: toMediaPosition(deviceClockPoint.atMediaMs),
    precision: "exact",
    uncertaintyMs: ANCHOR_PRECISION_MS[anchorPrecision],
    note,
  };
}
