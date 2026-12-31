/**
 * Setting an anchor by hand (“Anker setzen”): which files of a device can carry the first point, which recordings know
 * the time of the moment, how far the device's clock is off if the two points show the same moment, and how the two
 * points are handed to the main process. The time of the moment may also be read or heard in the device's own file
 * (“Uhrzeit ist zu sehen oder zu hören”): then the typed time takes the place of the second point.
 */
import type { SourceKind } from "@feldspur/core";
import {
  getPlainDateTimeMsNear,
  getPlainDateTimeRangeNearPoint,
  SECOND_DURATION_MS,
  toMilliseconds,
} from "@feldspur/core/time";
import {
  PRECISION_UNCERTAINTY_MS,
  type AnchorInput,
  type Precision,
  type SessionView,
  type SourceView,
  type TimeEvidenceInput,
} from "../../../shared/api/index.ts";

/** A point in a file: the file and how far into it, from its start. A photo has only the point 0. */
export interface AnchorPoint {
  source: SourceView;
  atMediaMs: number;
}

/**
 * A point in a file where only the file's id is at hand: as the room's store keeps the points of an anchor that is
 * being set, and as listening takes the two points of a suggestion or a set anchor (`getStereoPair`).
 */
export interface StoredAnchorPoint {
  sourceId: string;
  atMediaMs: number;
}

/**
 * The two points of an anchor that is being set, in the order of the flow, each with the number of its step
 * (“Schritt 1”, “Stelle 1”).
 */
export const ANCHOR_POINT_KINDS = {
  /** The first point, in a file of the device whose clock is set. */
  deviceClock: { stepNumber: 1 },
  /** The second point, in the recording with the known time. */
  reference: { stepNumber: 2 },
} as const satisfies Record<string, { stepNumber: number }>;

/** Which point of an anchor that is being set: a key of `ANCHOR_POINT_KINDS`. */
export type AnchorPointKind = keyof typeof ANCHOR_POINT_KINDS;

/**
 * How exactly the two points show the same moment: per choice the ± uncertainty in milliseconds the anchor keeps
 * (`AnchorView.uncertaintyMs`), the most exact first.
 */
export const ANCHOR_PRECISION_UNCERTAINTY_MS = {
  /** On the second: a clap, a door, a word. */
  second: toMilliseconds({ seconds: 1 }),
  /** Within five seconds. */
  fiveSeconds: toMilliseconds({ seconds: 5 }),
  /** Within half a minute: the same scene, no sharp moment. */
  halfMinute: toMilliseconds({ seconds: 30 }),
} as const satisfies Record<string, number>;

/** How exactly an anchor set by hand hits the moment: the keys of `ANCHOR_PRECISION_UNCERTAINTY_MS`. */
export type AnchorPrecision = keyof typeof ANCHOR_PRECISION_UNCERTAINTY_MS;

/**
 * The smallest offset or move that “Anker setzen” names: it speaks in whole seconds (`formatDurationDigitsWithDays` and
 * `formatDurationDigits` round), so less than this reads as a clock that runs right and files that stay, not as
 * “geht 0:00 nach” or “rückt 0:00 Min. später”.
 */
export const SMALLEST_SHOWN_ANCHOR_OFFSET_MS = toMilliseconds({ milliseconds: 500 });

/** Kinds of files that run in time, so a point in them can be searched. */
const RECORDING_KINDS: ReadonlySet<SourceKind> = new Set(["audio", "video"]);

/**
 * How the time is there at the point in the device's own file, each with how the main process records it. A photo can
 * only show it and a sound recording only say it; a video can do both, so there the flow asks.
 */
const OBSERVED_TIME_SENSES = {
  /** A clock in the picture: recorded as a time read off a clock that sets the device's clock (“abgelesen”). */
  seen: { evidenceKind: "manual", origin: "read", syncDevice: true },
  /** A time said aloud: recorded as an announced time at the point (“Angesagt”). */
  heard: { evidenceKind: "spoken" },
} as const satisfies Record<string, Pick<TimeEvidenceInput, "evidenceKind" | "origin" | "syncDevice">>;

/** How the time is there at the point: the keys of `OBSERVED_TIME_SENSES`. */
export type ObservedTimeSense = keyof typeof OBSERVED_TIME_SENSES;

/**
 * How exactly a time that is read or heard can be typed: per level the flow offers the ± uncertainty in milliseconds,
 * the most exact first. The levels are those of every time typed by hand (`PRECISION_UNCERTAINTY_MS`), without the
 * roughest.
 */
export const OBSERVED_TIME_PRECISION_UNCERTAINTY_MS = {
  /** A clock that shows seconds, or a time said to the second. */
  exact: PRECISION_UNCERTAINTY_MS.exact,
  /** A clock that shows minutes. */
  approx: PRECISION_UNCERTAINTY_MS.approx,
  /** A clock far away or hard to read. */
  near: PRECISION_UNCERTAINTY_MS.near,
} as const satisfies Partial<Record<Precision, number>>;

/** How exactly a time that is read or heard was typed: the keys of `OBSERVED_TIME_PRECISION_UNCERTAINTY_MS`. */
export type ObservedTimePrecision = keyof typeof OBSERVED_TIME_PRECISION_UNCERTAINTY_MS;

/**
 * A typed time of day as the main process reads it (`parsePlainTimeString`): hours, then minutes and seconds with two
 * digits each. What `PlainTimeInput` reports while a part is still being typed (“10:2”, “10:”, “10:20:4”) does not
 * match, so nothing follows from half a time, and nothing is handed on that the main process would refuse.
 */
const COMPLETE_PLAIN_TIME_STRING_PATTERN = /^(\d{1,2}):(\d{2})(?::(\d{2}))?$/;

/** Whether a file runs in time (a recording) rather than showing one moment (a photo). */
export function isRecording(source: SourceView): boolean {
  return RECORDING_KINDS.has(source.sourceKind);
}

/**
 * The files of a device in which the first point can be shown: those on the axis that carry a time of the device's
 * clock (whatever their place rests on), in the order of the axis. Further images of a page do not count.
 */
export function findDeviceClockFiles(sessionView: Pick<SessionView, "sources">, deviceId: string): SourceView[] {
  return sessionView.sources
    .filter(
      (source) =>
        source.deviceId === deviceId && source.deviceClockStartPlainDateTimeMs !== null && source.mainImageId === null,
    )
    .filter((source) => source.startPlainDateTimeMs !== null)
    .sort((a, b) => (a.startPlainDateTimeMs ?? 0) - (b.startPlainDateTimeMs ?? 0));
}

/**
 * The recordings in which the same moment can be found with a known time: those of other devices whose clock is the
 * reference or already synced, in the order of the axis.
 */
export function findReferenceRecordings(
  sessionView: Pick<SessionView, "sources" | "devices">,
  deviceId: string,
): SourceView[] {
  const syncedDeviceIds = new Set(
    sessionView.devices
      .filter((device) => device.id !== deviceId && (device.isReference || device.offsetMs !== null))
      .map((device) => device.id),
  );
  return sessionView.sources
    .filter((source) => isRecording(source) && source.deviceId !== null && syncedDeviceIds.has(source.deviceId))
    .filter((source) => source.startPlainDateTimeMs !== null)
    .sort((a, b) => (a.startPlainDateTimeMs ?? 0) - (b.startPlainDateTimeMs ?? 0));
}

/**
 * What the device's clock showed at a point in one of its files, as the main process measures the clock
 * (`SourceView.deviceClockStartPlainDateTimeMs`), also when the file lies by another time, such as one entered by hand.
 * The point's file is one of `findDeviceClockFiles`, so it carries a time of the device's clock.
 */
export function getDeviceClockPlainDateTimeMs(deviceClockPoint: AnchorPoint): number {
  return (deviceClockPoint.source.deviceClockStartPlainDateTimeMs ?? 0) + deviceClockPoint.atMediaMs;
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
  recordings: readonly SourceView[],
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
 * A point in a file as the main process reads it back (`parseMediaPosition`): seconds with thousandths. Whole digits
 * alone would be read as m:ss there (“320” is 3:20), so the point always carries its decimal point.
 */
export function toMediaPosition(atMediaMs: number): string {
  return (Math.max(0, Math.round(atMediaMs)) / SECOND_DURATION_MS).toFixed(3);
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
    aAtMediaPosition: toMediaPosition(referencePoint.atMediaMs),
    bSourceId: deviceClockPoint.source.id,
    bAtMediaPosition: toMediaPosition(deviceClockPoint.atMediaMs),
    precision: "exact",
    uncertaintyMs: ANCHOR_PRECISION_UNCERTAINTY_MS[anchorPrecision],
    note,
  };
}

/**
 * How the time is there at the point of a file: a photo shows it, a sound recording says it.
 *
 * @returns `null` for a video, where either can be true and the flow asks (`chosenObservedTimeSense`).
 */
export function findObservedTimeSenseOfFile(source: SourceView): ObservedTimeSense | null {
  if (source.sourceKind === "video") return null;
  return isRecording(source) ? "heard" : "seen";
}

/** Whether a typed time of day is complete, so that something can follow from it and the main process takes it. */
export function isCompletePlainTimeString(plainTimeString: string): boolean {
  return COMPLETE_PLAIN_TIME_STRING_PATTERN.test(plainTimeString.trim());
}

/**
 * How far the device's clock is off if the typed time was to be read or heard at the point: what the clock showed
 * minus the time it was. Positive: the clock runs ahead. The typed time means the day the main process gives it
 * (`getPlainDateTimeMsNear` near `getPlainDateTimeRangeNearPoint`: where the point lies now, or for a file without a
 * place the span of the session's recordings), so the offset shown is the one that is stored, also when the device's
 * clock is days off or the file lies by a time of its own.
 *
 * @param sessionView The session: its date and where its files lie.
 * @param observedPlainTimeString The time as typed into `PlainTimeInput`.
 * @returns `null` while the text is no complete time of day (empty, half typed, or past 23:59:59).
 */
export function getAnchorOffsetMsFromObservedTime(
  deviceClockPoint: AnchorPoint,
  sessionView: Pick<SessionView, "session" | "sources">,
  observedPlainTimeString: string,
): number | null {
  const observedPlainTime = parseCompletePlainTimeString(observedPlainTimeString);
  if (!observedPlainTime) return null;
  const { source, atMediaMs } = deviceClockPoint;
  const pointPlainDateTimeMs = source.startPlainDateTimeMs === null ? null : source.startPlainDateTimeMs + atMediaMs;
  const plainDateTimeRangeNearPoint = getPlainDateTimeRangeNearPoint(pointPlainDateTimeMs, sessionView.sources);
  const observedPlainDateTimeMs = getPlainDateTimeMsNear(
    sessionView.session.date,
    observedPlainTime,
    plainDateTimeRangeNearPoint,
  );
  return getDeviceClockPlainDateTimeMs(deviceClockPoint) - observedPlainDateTimeMs;
}

/**
 * The time that is read or heard at the point, as the main process takes it. A time heard in a recording is an
 * announced time at that point (`spoken`); a time seen (a clock in a photo or in the picture of a video) is entered as
 * read off a clock at that point, and the device's clock is set by it (`manual`, `origin: "read"`, `syncDevice`).
 *
 * @param chosenObservedTimeSense What the flow asked for a video; a photo and a sound recording decide by themselves.
 */
export function createObservedTimeEvidenceInput(
  deviceClockPoint: AnchorPoint,
  chosenObservedTimeSense: ObservedTimeSense,
  observedPlainTimeString: string,
  observedTimePrecision: ObservedTimePrecision,
  note: string,
): TimeEvidenceInput {
  const { source, atMediaMs } = deviceClockPoint;
  const typedTimeEvidence = {
    sourceId: source.id,
    plainTimeString: observedPlainTimeString.trim(),
    precision: observedTimePrecision,
    note,
    // A photo has no point in time of its own.
    atMediaPosition: isRecording(source) ? toMediaPosition(atMediaMs) : "",
  };
  const observedTimeSense = findObservedTimeSenseOfFile(source) ?? chosenObservedTimeSense;
  return { ...typedTimeEvidence, ...OBSERVED_TIME_SENSES[observedTimeSense] };
}

/**
 * The time of day a typed text names, as the main process reads it.
 *
 * @param plainTimeString “10:15” or “10:15:30”, as `PlainTimeInput` reports a complete time.
 * @returns `null` for a text that is no complete time of day (half typed, or past 23:59:59).
 */
function parseCompletePlainTimeString(plainTimeString: string): Temporal.PlainTimeLike | null {
  const match = COMPLETE_PLAIN_TIME_STRING_PATTERN.exec(plainTimeString.trim());
  if (!match) return null;
  const [hour, minute, second] = [Number(match[1]), Number(match[2]), Number(match[3] ?? 0)];
  return hour > 23 || minute > 59 || second > 59 ? null : { hour, minute, second };
}
