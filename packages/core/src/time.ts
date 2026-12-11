/**
 * Representation of time in Feldspur.
 *
 * All times of day on the timeline are “session local time”: the wall-clock time
 * at the place, without a time zone. Stored internally as milliseconds, read as if
 * the local time were UTC (`LocalMs`). That keeps computation within a field day
 * simple addition; even across a daylight saving change nothing
 * that the device displayed is shifted.
 *
 * Basis for everything else: time evidence, positions, episodes and montage compute in `LocalMs`. Conversion happens
 * only when reading UTC timestamps and for devices with their own time zone (`utcToLocal`, `localToUtc`). Without Node;
 * the UI uses the file too (`@feldspur/core/time`).
 */
import { bug } from "./errors.ts";

/** Wall-clock time at the session's place in ms, read as UTC. */
export type LocalMs = number;

const LOCAL_RE = /^(\d{4})-(\d{2})-(\d{2})[T ](\d{2}):(\d{2})(?::(\d{2})(?:[.,](\d{1,3}))?)?$/;

/**
 * LocalMs as a calendar date with time of day, without zone. The detour via UTC is only reading the number: `LocalMs`
 * counts the wall-clock time as if it were UTC. Fractions of a millisecond are dropped (truncated as with `Date`, so a
 * display does not show the next second shortly before the full second).
 */
function toPlain(t: LocalMs): Temporal.PlainDateTime {
  return Temporal.Instant.fromEpochMilliseconds(Math.floor(t)).toZonedDateTimeISO("UTC").toPlainDateTime();
}

const MS = { day: 86_400_000, hour: 3_600_000, minute: 60_000, second: 1000 };

/** A calendar date with time of day, without zone, as LocalMs; the way back from `toPlainDateTime`. */
export function toLocalMs(plain: Temporal.PlainDateTime): LocalMs {
  return plain.toZonedDateTime("UTC").epochMilliseconds;
}

/** LocalMs as a calendar date with time of day, for computing with the calendar (fractions of a ms are dropped). */
export function toPlainDateTime(t: LocalMs): Temporal.PlainDateTime {
  return toPlain(t);
}

/** The calendar day of a LocalMs: "2026-09-14". */
export function toCalendarDay(t: LocalMs): string {
  return toPlain(t).toPlainDate().toString();
}

/**
 * Move a LocalMs by whole calendar days; the time of day stays, fractions of a millisecond too. LocalMs knows no
 * clock change, so a day is always the same span of wall-clock time.
 */
export function addDays(t: LocalMs, days: number): LocalMs {
  if (days === 0) return t;
  const whole = Math.floor(t);
  return toLocalMs(toPlain(whole).add({ days })) + (t - whole);
}

/**
 * Whole days from one calendar day ("2026-09-14") to another, negative if `to` lies before `from`.
 *
 * @returns `null` if either is no calendar day (an empty or half typed date field, 31 February).
 */
export function countDaysBetween(from: string, to: string): number | null {
  if (!isCalendarDate(from) || !isCalendarDate(to)) return null;
  return Temporal.PlainDate.from(from).until(Temporal.PlainDate.from(to)).days;
}

/** A span written as a Temporal duration (`{ minutes: 5 }`) in milliseconds, for limits and tolerances. */
export function toMilliseconds(span: Temporal.DurationLike): number {
  return Temporal.Duration.from(span).total("milliseconds");
}

/**
 * Date and time of day (month 1–12) → LocalMs. Validates nothing; `isValidLocal` is for that. Fields outside their
 * range overflow, downwards too (hour 24 is midnight of the next day, hour −1 is 23:00 of the previous day, 31 February
 * is 3 March, day 0 is the last day of the previous month), so computations like “hour plus 1” need no special case.
 * Fractions are truncated. Does not throw: if a field is not a finite number, the result is NaN.
 */
export function localMs(year: number, month: number, day: number, hour = 0, minute = 0, second = 0, ms = 0): LocalMs {
  const fields = [year, month, day, hour, minute, second, ms];
  if (!fields.every(Number.isFinite)) return Number.NaN;
  const [y, mo, d, h, mi, s, f] = fields.map(Math.trunc) as [number, number, number, number, number, number, number];
  // Months via the calendar (different lengths), everything smaller as a fixed span in milliseconds.
  const monthStart = new Temporal.PlainDate(y, 1, 1).add({ months: mo - 1 }).toZonedDateTime("UTC").epochMilliseconds;
  return monthStart + (d - 1) * MS.day + h * MS.hour + mi * MS.minute + s * MS.second + f;
}

/** Checks whether the fields form a real date (no 31 February). */
export function isValidLocal(year: number, month: number, day: number, hour = 0, minute = 0, second = 0): boolean {
  try {
    Temporal.PlainDateTime.from({ year, month, day, hour, minute, second }, { overflow: "reject" });
    return true;
  } catch {
    return false;
  }
}

/** Checks a calendar date in the form "2026-09-14" (no 31 February). */
export function isCalendarDate(text: string): boolean {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(text);
  return !!m && isValidLocal(Number(m[1]), Number(m[2]), Number(m[3]));
}

/**
 * Midnight of a calendar date ("2026-09-14") as LocalMs. Does not throw: a day the month does not have (31 February)
 * overflows as in `localMs`; anything else (month 0 or 13, day 0, no date) yields NaN. Older project files can contain
 * such dates.
 */
export function dayStartMs(date: string): LocalMs {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date);
  if (!m) return Number.NaN;
  const [year, month, day] = [Number(m[1]), Number(m[2]), Number(m[3])];
  return month >= 1 && month <= 12 && day >= 1 && day <= 31 ? localMs(year, month, day) : Number.NaN;
}

/** "2026-09-14T10:15:00" or "2026-09-14 10:15:00.250" → LocalMs. */
export function parseLocal(text: string): LocalMs {
  const m = LOCAL_RE.exec(text.trim());
  if (!m) throw bug("core/time", `Keine Ortszeit: "${text}"`);
  const [y, mo, d, h, mi, s = "0", frac = "0"] = m.slice(1) as string[];
  const parts = [y, mo, d, h, mi, s].map(Number) as [number, number, number, number, number, number];
  if (!isValidLocal(...parts)) throw bug("core/time", `Invalid local time: "${text}"`);
  return localMs(...parts, Number(frac.padEnd(3, "0")));
}

const pad = (n: number, w = 2) => String(n).padStart(w, "0");

// No time (NaN, infinite): the display writes that out instead of throwing, as before with `Date`.
const NO_CLOCK = "NaN:NaN:NaN";
const NO_TIME = "NaN-NaN-NaN";

/** LocalMs → "2026-09-14T10:15:00" (with `.sss` if needed or wanted). */
export function formatLocal(t: LocalMs, options: { ms?: boolean } = {}): string {
  if (!Number.isFinite(t)) return `${NO_TIME}T${NO_CLOCK}`;
  const p = toPlain(t);
  return p.toString({ fractionalSecondDigits: options.ms || p.millisecond ? 3 : 0 });
}

/** LocalMs → "10:15:00". */
export function formatTimeOfDay(t: LocalMs): string {
  if (!Number.isFinite(t)) return NO_CLOCK;
  return toPlain(t).toPlainTime().toString({ fractionalSecondDigits: 0 });
}

/** Dauer in ms → "−2:47" / "+0:04" / "1:02:03". */
export function formatDuration(ms: number, options: { sign?: boolean } = {}): string {
  const sign = ms < 0 ? "−" : options.sign ? "+" : "";
  let s = Math.round(Math.abs(ms) / 1000);
  const d = Math.floor(s / 86_400);
  s -= d * 86_400;
  const h = Math.floor(s / 3600);
  s -= h * 3600;
  const m = Math.floor(s / 60);
  s -= m * 60;
  // From one day on (wrongly set clocks): „+3 Tage 2:00:00“.
  if (d) return `${sign}${d} ${d === 1 ? "Tag" : "Tage"} ${h}:${pad(m)}:${pad(s)}`;
  return h ? `${sign}${h}:${pad(m)}:${pad(s)}` : `${sign}${m}:${pad(s)}`;
}

/**
 * True UTC time → wall-clock time in the time zone (IANA, e.g. "Europe/Berlin"). Fractions of a millisecond are kept:
 * only the zone's offset at this moment is computed.
 */
export function utcToLocal(utcMs: number, timeZone: string): LocalMs {
  const at = Temporal.Instant.fromEpochMilliseconds(Math.floor(utcMs)).toZonedDateTimeISO(timeZone);
  return utcMs + at.offsetNanoseconds / 1e6;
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
export function localToUtc(t: LocalMs, timeZone: string): number {
  const whole = Math.floor(t);
  const utc = toPlain(whole).toZonedDateTime(timeZone, { disambiguation: "compatible" }).epochMilliseconds;
  return utc + (t - whole);
}

/** Now as a UTC timestamp for the project file and the export: "2026-09-14T08:15:00.123Z". */
export function nowIso(): string {
  return Temporal.Now.instant().toString({ fractionalSecondDigits: 3 });
}
