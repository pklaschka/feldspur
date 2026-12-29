/**
 * Representation of time in Feldspur.
 *
 * Every point on the timeline is a date and time of day as a clock at the session's place showed it, without a time
 * zone: what Temporal calls a `PlainDateTime`. Feldspur keeps it as a number, `PlainDateTimeMs`: the milliseconds a
 * `PlainDateTime` would have if it were UTC (0 = 1970-01-01 00:00 at the place). That keeps computation within a field
 * day simple addition; even across a daylight saving change nothing that the device displayed is shifted. Names follow
 * Temporal: “plainDateTime” is a `Temporal.PlainDateTime`, “plainDateTimeMs” this number; “local” is avoided, because
 * it sounds like the computer's time zone.
 *
 * Basis for everything else: time evidence, positions, episodes and montage compute in `PlainDateTimeMs`. Conversion
 * happens only when reading UTC timestamps and for devices with their own time zone (`convertEpochMsToPlainDateTimeMs`,
 * `convertPlainDateTimeMsToEpochMs`). Without Node; the UI uses the file too (`@feldspur/core/time`).
 */
import { createBugError } from "./errors.ts";
import type { SourceKind } from "./model.ts";

/**
 * A point on the timeline: date and time of day as a clock at the session's place showed it, without a time zone.
 *
 * The number is the milliseconds the `Temporal.PlainDateTime` would have if it were UTC, so 0 is 1970-01-01 00:00 at
 * the place. It is not a moment in UTC: two sessions in different time zones can have the same value for different
 * moments. Within a session, differences are plain durations (`bMs - aMs`), also across a daylight saving change.
 *
 * Names: a value of this type ends in `PlainDateTimeMs` (`startPlainDateTimeMs`, `notedAtPlainDateTimeMs`). Other
 * millisecond scales say theirs: `…EpochMs` (a moment, ms since 1970-01-01 00:00 UTC, as in
 * `Temporal.Instant.epochMilliseconds`), `…FromDayStartMs` (since midnight of the session's date), `…MediaMs` (position
 * in a file, such as `atMediaMs`), `…MonotonicMs` (`MonotonicMs`), `…DurationMs` or a bare `…Ms` for a span. Convert
 * only with the helpers in this file (`toPlainDateTime`, `convertEpochMsToPlainDateTimeMs`,
 * `convertPlainDateTimeMsToEpochMs`).
 */
export type PlainDateTimeMs = number;

/**
 * A point on the clock of `performance.now()`: ms since the page was loaded. This clock only runs forward and is not
 * set anew when someone corrects the time of the computer, so it suits measuring how much time has passed. The number
 * alone says nothing, only the distance between two of them does (`nowMonotonicMs - startedAtMonotonicMs`).
 */
export type MonotonicMs = number;

/** A span on the timeline from one point to another (both included). */
export interface PlainDateTimeRange {
  startPlainDateTimeMs: PlainDateTimeMs;
  endPlainDateTimeMs: PlainDateTimeMs;
}

/** A file with its place on the timeline, as far as the day of a typed time needs it; `null`: no place yet. */
export interface PlacedFile {
  sourceKind: SourceKind;
  startPlainDateTimeMs: PlainDateTimeMs | null;
  endPlainDateTimeMs: PlainDateTimeMs | null;
}

/** A file with its place, and whether that place says the day too (`Placement.isDateUnknown`, `resolve.ts`). */
export interface PlacedFileWithDateState extends PlacedFile {
  /** The place rests on a time of day typed before the session's date was known. */
  isDateUnknown: boolean;
}

const PLAIN_DATE_TIME_PATTERN = /^(\d{4})-(\d{2})-(\d{2})[T ](\d{2}):(\d{2})(?::(\d{2})(?:[.,](\d{1,3}))?)?$/;

const MS_PER = { day: 86_400_000, hour: 3_600_000, minute: 60_000, second: 1000 };

/** This far beyond the edge of the range a time is near, the neighbouring day is still a candidate (issue #152). */
const NEAR_DAY_MARGIN_DURATION_MS = toMilliseconds({ hours: 3 });

/**
 * Kinds of files whose places make up the time range of the session's recordings. Diary pages do not count, because
 * their place depends on times typed by hand; notes, tracks and other files carry no time of their own.
 */
const RECORDINGS_RANGE_SOURCE_KINDS: ReadonlySet<SourceKind> = new Set(["audio", "video", "photo"]);

/**
 * One second in milliseconds (`toMilliseconds({ seconds: 1 })`): for turning milliseconds into the seconds that media
 * elements and Web Audio count in, and back.
 */
export const SECOND_DURATION_MS = toMilliseconds({ seconds: 1 });

/** One minute in milliseconds (`toMilliseconds({ minutes: 1 })`): for turning milliseconds into minutes and back. */
export const MINUTE_DURATION_MS = toMilliseconds({ minutes: 1 });

// No time (NaN, infinite): the display writes that out instead of throwing, as before with `Date`.
const NO_PLAIN_TIME_STRING = "NaN:NaN:NaN";
const NO_PLAIN_DATE_STRING = "NaN-NaN-NaN";

/** A calendar date with time of day, without zone, as PlainDateTimeMs; the way back from `toPlainDateTime`. */
export function toPlainDateTimeMs(plainDateTime: Temporal.PlainDateTime): PlainDateTimeMs {
  return plainDateTime.toZonedDateTime("UTC").epochMilliseconds;
}

/**
 * PlainDateTimeMs as a calendar date with time of day, without zone. The detour via UTC is only reading the number:
 * `PlainDateTimeMs` counts the wall-clock time as if it were UTC. Fractions of a millisecond are dropped (truncated as
 * with `Date`, so a display does not show the next second shortly before the full second).
 */
export function toPlainDateTime(plainDateTimeMs: PlainDateTimeMs): Temporal.PlainDateTime {
  return Temporal.Instant.fromEpochMilliseconds(Math.floor(plainDateTimeMs))
    .toZonedDateTimeISO("UTC")
    .toPlainDateTime();
}

/** The calendar day of a PlainDateTimeMs as `Temporal.PlainDate` text: "2026-09-14". */
export function toPlainDateString(plainDateTimeMs: PlainDateTimeMs): string {
  return toPlainDateTime(plainDateTimeMs).toPlainDate().toString();
}

/**
 * Move a PlainDateTimeMs by whole calendar days; the time of day stays, fractions of a millisecond too. PlainDateTimeMs
 * knows no clock change, so a day is always the same span of wall-clock time.
 */
export function addDays(plainDateTimeMs: PlainDateTimeMs, days: number): PlainDateTimeMs {
  if (days === 0) return plainDateTimeMs;
  const whole = Math.floor(plainDateTimeMs);
  return toPlainDateTimeMs(toPlainDateTime(whole).add({ days })) + (plainDateTimeMs - whole);
}

/**
 * The day a time of day without a date means: if a session runs past midnight, “00:02” usually means the next day.
 * Among the day before the session's, the session's and the day after, the one is chosen on which the time is closest
 * to `nearPlainDateTimeRange` (the point in a file where the time was read or heard, by its current position, or the
 * span of the session's recordings). Only days that `nearPlainDateTimeRange` touches (with a three-hour margin) are
 * candidates; on a tie and without `nearPlainDateTimeRange`, the session's day is kept. Main process and UI both take a
 * typed time this way, so the offset the UI shows while a time is typed is the one that is stored.
 *
 * @param sessionPlainDateString The session's date, “2026-09-14”.
 */
export function getPlainDateTimeMsNear(
  sessionPlainDateString: string,
  plainTime: Temporal.PlainTimeLike,
  nearPlainDateTimeRange: PlainDateTimeRange | null,
): PlainDateTimeMs {
  const onSessionDatePlainDateTimeMs = toPlainDateTimeMs(
    Temporal.PlainDate.from(sessionPlainDateString).toPlainDateTime(Temporal.PlainTime.from(plainTime)),
  );
  if (!nearPlainDateTimeRange) return onSessionDatePlainDateTimeMs;
  const { startPlainDateTimeMs, endPlainDateTimeMs } = nearPlainDateTimeRange;
  // Calendar days as "2026-09-14" compare in order as text.
  const firstPlainDateString = toPlainDateString(startPlainDateTimeMs - NEAR_DAY_MARGIN_DURATION_MS);
  const lastPlainDateString = toPlainDateString(endPlainDateTimeMs + NEAR_DAY_MARGIN_DURATION_MS);
  const getDistanceDurationMs = (candidatePlainDateTimeMs: PlainDateTimeMs) =>
    Math.max(startPlainDateTimeMs - candidatePlainDateTimeMs, candidatePlainDateTimeMs - endPlainDateTimeMs, 0);
  let closestPlainDateTimeMs = onSessionDatePlainDateTimeMs;
  for (const candidatePlainDateTimeMs of [
    addDays(onSessionDatePlainDateTimeMs, -1),
    addDays(onSessionDatePlainDateTimeMs, 1),
  ]) {
    const candidatePlainDateString = toPlainDateString(candidatePlainDateTimeMs);
    if (candidatePlainDateString < firstPlainDateString || candidatePlainDateString > lastPlainDateString) continue;
    if (getDistanceDurationMs(candidatePlainDateTimeMs) < getDistanceDurationMs(closestPlainDateTimeMs))
      closestPlainDateTimeMs = candidatePlainDateTimeMs;
  }
  return closestPlainDateTimeMs;
}

/**
 * The time range of the session's recordings (audio, video, photos) by their current place.
 *
 * @returns `null` as long as none of them is placed.
 */
export function getRecordingsPlainDateTimeRange(placedFiles: Iterable<PlacedFile>): PlainDateTimeRange | null {
  let startPlainDateTimeMs = Infinity;
  let endPlainDateTimeMs = -Infinity;
  for (const placedFile of placedFiles) {
    if (!RECORDINGS_RANGE_SOURCE_KINDS.has(placedFile.sourceKind) || placedFile.startPlainDateTimeMs === null) continue;
    startPlainDateTimeMs = Math.min(startPlainDateTimeMs, placedFile.startPlainDateTimeMs);
    endPlainDateTimeMs = Math.max(endPlainDateTimeMs, placedFile.endPlainDateTimeMs ?? placedFile.startPlainDateTimeMs);
  }
  return startPlainDateTimeMs <= endPlainDateTimeMs ? { startPlainDateTimeMs, endPlainDateTimeMs } : null;
}

/**
 * Whether a session's date still waits for its material: it follows the material, and none of the recordings says what
 * day it was. A recording that lies only by a time of day someone typed does not: “10:15” names no day. Computes what
 * `FieldSession.isDateUnknown` stores; whoever shows or prints a date reads it there.
 *
 * @param placedFiles The session's files with their places.
 */
export function isDateUnknown(
  session: { isDateFollowingMaterial: boolean },
  placedFiles: Iterable<PlacedFileWithDateState>,
): boolean {
  return session.isDateFollowingMaterial && getDatedRecordingsPlainDateTimeRange(placedFiles) === null;
}

/**
 * The time range of those recordings whose place says the day too: what a session's date is read from.
 *
 * @returns `null` as long as no recording says what day it was.
 */
export function getDatedRecordingsPlainDateTimeRange(
  placedFiles: Iterable<PlacedFileWithDateState>,
): PlainDateTimeRange | null {
  return getRecordingsPlainDateTimeRange([...placedFiles].filter((placedFile) => !placedFile.isDateUnknown));
}

/**
 * What a time of day typed for a point in a file is near (`getPlainDateTimeMsNear`): the point itself, by where its
 * file lies now; for a file without a place, the time range of the session's recordings. Main process and UI both take
 * a typed time this way, so the offset the UI shows while a time is typed is the one that is stored.
 *
 * @param pointPlainDateTimeMs Where the point lies now; `null` while its file has no place.
 * @param placedFiles The session's files with their places, for a point without one.
 * @returns `null` when neither the point nor any recording has a place: then the session's day counts.
 */
export function getPlainDateTimeRangeNearPoint(
  pointPlainDateTimeMs: PlainDateTimeMs | null,
  placedFiles: Iterable<PlacedFile>,
): PlainDateTimeRange | null {
  if (pointPlainDateTimeMs !== null)
    return { startPlainDateTimeMs: pointPlainDateTimeMs, endPlainDateTimeMs: pointPlainDateTimeMs };
  return getRecordingsPlainDateTimeRange(placedFiles);
}

/**
 * Whole days from one calendar day ("2026-09-14") to another, negative if `to` lies before `from`.
 *
 * @returns `null` if either is no calendar day (an empty or half typed date field, 31 February).
 */
export function countDaysBetween(from: string, to: string): number | null {
  if (!isPlainDateString(from) || !isPlainDateString(to)) return null;
  return Temporal.PlainDate.from(from).until(Temporal.PlainDate.from(to)).days;
}

/** A span written as a Temporal duration (`{ minutes: 5 }`) in milliseconds, for limits and tolerances. */
export function toMilliseconds(duration: Temporal.DurationLike): number {
  return Temporal.Duration.from(duration).total("milliseconds");
}

/**
 * Date and time of day (month 1–12) → PlainDateTimeMs. Validates nothing; `isValidPlainDateTime` is for that. Fields
 * outside their range overflow, downwards too (hour 24 is midnight of the next day, hour −1 is 23:00 of the previous
 * day, 31 February is 3 March, day 0 is the last day of the previous month), so computations like “hour plus 1” need no
 * special case. Fractions are truncated. Does not throw: if a field is not a finite number, the result is NaN.
 */
export function createPlainDateTimeMs(
  year: number,
  month: number,
  day: number,
  hour = 0,
  minute = 0,
  second = 0,
  millisecond = 0,
): PlainDateTimeMs {
  const fields = [year, month, day, hour, minute, second, millisecond];
  if (!fields.every(Number.isFinite)) return Number.NaN;
  const [wholeYear, wholeMonth, wholeDay, wholeHour, wholeMinute, wholeSecond, wholeMs] = fields.map(Math.trunc) as [
    number,
    number,
    number,
    number,
    number,
    number,
    number,
  ];
  // Months via the calendar (different lengths), everything smaller as a fixed span in milliseconds.
  const monthStart = new Temporal.PlainDate(wholeYear, 1, 1)
    .add({ months: wholeMonth - 1 })
    .toZonedDateTime("UTC").epochMilliseconds;
  return (
    monthStart +
    (wholeDay - 1) * MS_PER.day +
    wholeHour * MS_PER.hour +
    wholeMinute * MS_PER.minute +
    wholeSecond * MS_PER.second +
    wholeMs
  );
}

/** Checks whether the fields form a real date (no 31 February). */
export function isValidPlainDateTime(
  year: number,
  month: number,
  day: number,
  hour = 0,
  minute = 0,
  second = 0,
): boolean {
  try {
    Temporal.PlainDateTime.from({ year, month, day, hour, minute, second }, { overflow: "reject" });
    return true;
  } catch {
    return false;
  }
}

/** Checks a date as `Temporal.PlainDate` text, "2026-09-14" (no 31 February). */
export function isPlainDateString(text: string): boolean {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(text);
  return !!match && isValidPlainDateTime(Number(match[1]), Number(match[2]), Number(match[3]));
}

/**
 * Midnight of a date given as `Temporal.PlainDate` text ("2026-09-14") as PlainDateTimeMs. Does not throw: a day the
 * month does not have (31 February) overflows as in `createPlainDateTimeMs`; anything else (month 0 or 13, day 0, no
 * date) yields NaN. Older project files can contain such dates.
 */
export function getDayStartPlainDateTimeMs(plainDateString: string): PlainDateTimeMs {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(plainDateString);
  if (!match) return Number.NaN;
  const [year, month, day] = [Number(match[1]), Number(match[2]), Number(match[3])];
  return month >= 1 && month <= 12 && day >= 1 && day <= 31 ? createPlainDateTimeMs(year, month, day) : Number.NaN;
}

/** "2026-09-14T10:15:00" or "2026-09-14 10:15:00.250" → PlainDateTimeMs. */
export function parsePlainDateTimeMs(text: string): PlainDateTimeMs {
  const match = PLAIN_DATE_TIME_PATTERN.exec(text.trim());
  if (!match) throw createBugError("core/time", `Not a plain date and time: "${text}"`);
  const [year, month, day, hour, minute, second = "0", fraction = "0"] = match.slice(1) as string[];
  const parts = [year, month, day, hour, minute, second].map(Number) as [
    number,
    number,
    number,
    number,
    number,
    number,
  ];
  if (!isValidPlainDateTime(...parts)) throw createBugError("core/time", `Invalid plain date and time: "${text}"`);
  return createPlainDateTimeMs(...parts, Number(fraction.padEnd(3, "0")));
}

/** PlainDateTimeMs → "2026-09-14T10:15:00" (with `.sss` if needed or wanted). */
export function formatPlainDateTimeMs(
  plainDateTimeMs: PlainDateTimeMs,
  options: { withMilliseconds?: boolean } = {},
): string {
  if (!Number.isFinite(plainDateTimeMs)) return `${NO_PLAIN_DATE_STRING}T${NO_PLAIN_TIME_STRING}`;
  const plainDateTime = toPlainDateTime(plainDateTimeMs);
  return plainDateTime.toString({
    fractionalSecondDigits: options.withMilliseconds || plainDateTime.millisecond ? 3 : 0,
  });
}

/**
 * PlainDateTimeMs → "10:15:00", or "10:15" with `{ smallestUnit: "minute" }` (cut off like a clock shows it, not
 * rounded).
 */
export function toPlainTimeString(
  plainDateTimeMs: PlainDateTimeMs,
  // union: the units of Temporal's own `toString({ smallestUnit })` that a plain time string ends in
  options: { smallestUnit?: "minute" | "second" } = {},
): string {
  const smallestUnit = options.smallestUnit ?? "second";
  if (!Number.isFinite(plainDateTimeMs))
    return smallestUnit === "minute" ? NO_PLAIN_TIME_STRING.slice(0, 5) : NO_PLAIN_TIME_STRING;
  return toPlainDateTime(plainDateTimeMs).toPlainTime().toString({ smallestUnit });
}

/** Duration in ms → "−2:47" / "+0:04" / "1:02:03". */
export function formatDuration(durationMs: number, options: { sign?: boolean } = {}): string {
  const sign = durationMs < 0 ? "−" : options.sign ? "+" : "";
  const { days, hours, minutes, seconds } = Temporal.Duration.from({ milliseconds: Math.abs(durationMs) }).round({
    largestUnit: "day",
    smallestUnit: "second",
  });
  // From one day on (wrongly set clocks): „+3 Tage 2:00:00“.
  if (days) return `${sign}${days} ${days === 1 ? "Tag" : "Tage"} ${hours}:${pad(minutes)}:${pad(seconds)}`;
  return hours ? `${sign}${hours}:${pad(minutes)}:${pad(seconds)}` : `${sign}${minutes}:${pad(seconds)}`;
}

/**
 * The language tag `Intl` formats with: British English for English, so the day comes before the month as in German
 * and times read 14:02, not 02:02 PM.
 *
 * @param locale UI language (`i18n.locale`).
 */
export function toIntlLocale(locale: string): string {
  return locale === "en" ? "en-GB" : locale;
}

/**
 * A calendar date for display: “14.09.2026” in German, “14 Sept 2026” in English.
 *
 * @param plainDateString Calendar date as ISO text, “2026-09-14”.
 * @param locale UI language (`i18n.locale`).
 * @param options.isShort Leaves out the year, where it goes without saying (sessions of one project): “14.09.”,
 *   “14 Sept”.
 * @returns The formatted date; the input unchanged if it is not a calendar date.
 */
export function formatDate(
  plainDateString: string,
  locale: string,
  { isShort = false }: { isShort?: boolean } = {},
): string {
  const isGerman = locale === "de";
  try {
    return Temporal.PlainDate.from(plainDateString).toLocaleString(toIntlLocale(locale), {
      // German writes both digits even without the year (“04.09.”, not “4.9.”).
      day: isShort && !isGerman ? "numeric" : "2-digit",
      // In English the month as a word, so the order cannot be misread.
      month: isGerman ? "2-digit" : "short",
      year: isShort ? undefined : "numeric",
    });
  } catch {
    return plainDateString;
  }
}

/**
 * True UTC time → wall-clock time in the time zone (IANA, e.g. "Europe/Berlin"). Fractions of a millisecond are kept:
 * only the zone's offset at this moment is computed.
 */
export function convertEpochMsToPlainDateTimeMs(epochMs: number, timeZone: string): PlainDateTimeMs {
  const at = Temporal.Instant.fromEpochMilliseconds(Math.floor(epochMs)).toZonedDateTimeISO(timeZone);
  return epochMs + at.offsetNanoseconds / 1e6;
}

/**
 * Wall-clock time in the time zone → UTC. The clock change is handled explicitly:
 *
 * - **Repeated hour** (end of daylight saving time, 02:30 exists twice): the earlier one wins.
 * - **Missing hour** (start of daylight saving time, 02:30 does not exist): the time is read with the offset before the
 *   change and thus lands one hour later on the wall clock (02:30 becomes 03:30 summer time). That is the time a clock
 *   that was not changed shows at that moment.
 *
 * Both correspond to Temporal's `disambiguation: "compatible"`.
 */
export function convertPlainDateTimeMsToEpochMs(plainDateTimeMs: PlainDateTimeMs, timeZone: string): number {
  const whole = Math.floor(plainDateTimeMs);
  const epochMs = toPlainDateTime(whole).toZonedDateTime(timeZone, { disambiguation: "compatible" }).epochMilliseconds;
  return epochMs + (plainDateTimeMs - whole);
}

/** Now as a UTC timestamp for the project file and the export: "2026-09-14T08:15:00.123Z". */
export function getNowIso(): string {
  return Temporal.Now.instant().toString({ fractionalSecondDigits: 3 });
}

function pad(value: number, width = 2) {
  return String(value).padStart(width, "0");
}
