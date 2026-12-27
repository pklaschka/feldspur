/**
 * Dates, times and sizes as the UI writes them, in the UI language. Calendar days travel as ISO text (“2026-09-14”) and
 * are read with `Temporal`, so no time zone can shift them by a day.
 */
import type { I18n } from "@lingui/core";
import { msg } from "@lingui/core/macro";
import { SECOND_DURATION_MS } from "@feldspur/core/time";

/** How `formatDurationDigits` writes fractions of a second. */
export interface DurationFractionOptions {
  /** How many digits follow the seconds: 1 writes tenths (“2:47,3”). */
  fractionDigits: number;
  /** The UI language (`i18n.locale`); it decides the decimal sign. */
  locale: string;
}

/** How `formatSecondsDigits` writes the number: its decimals and whether it carries a sign. */
type SecondsDigitsOptions = Pick<
  Intl.NumberFormatOptions,
  "minimumFractionDigits" | "maximumFractionDigits" | "signDisplay"
>;

/** From this size on an export is given in GB. */
const SMALLEST_EXPORT_IN_GIGABYTES = 1e8;

/** How many short labels a list names before it stops with “…”: a row of the list “Offen” stays one line. */
const MAX_NAMED_LABELS = 3;

const NO_BREAK_SPACE = "\u00a0";

/** The units `formatDurationShort` names, largest first. */
const SHORT_DURATION_UNITS = ["hours", "minutes", "seconds"] as const;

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
 * A calendar day for display: “14.09.2026” in German, “14 Sept 2026” in English.
 *
 * @param plainDateString Calendar day as ISO text, “2026-09-14”.
 * @param locale UI language (`i18n.locale`).
 * @returns The formatted day; the input unchanged if it is not a calendar day.
 */
export function formatDate(plainDateString: string, locale: string): string {
  try {
    // In English the month as a word, so the order cannot be misread.
    return Temporal.PlainDate.from(plainDateString).toLocaleString(toIntlLocale(locale), {
      day: "2-digit",
      month: locale === "de" ? "2-digit" : "short",
      year: "numeric",
    });
  } catch {
    return plainDateString;
  }
}

/**
 * A calendar day without its year, where the year goes without saying (sessions of one project): “14.09.” in German,
 * “14 Sept” in English.
 *
 * @param plainDateString Calendar day as ISO text, “2026-09-14”.
 * @param locale UI language (`i18n.locale`).
 * @returns The formatted day; the input unchanged if it is not a calendar day.
 */
export function formatDay(plainDateString: string, locale: string): string {
  try {
    const day = Temporal.PlainDate.from(plainDateString);
    // The sessions list writes both digits in German (“14.09.”, not “14.9.”).
    if (locale === "de") return day.toLocaleString(toIntlLocale(locale), { day: "2-digit", month: "2-digit" });
    return day.toLocaleString(toIntlLocale(locale), { day: "numeric", month: "short" });
  } catch {
    return plainDateString;
  }
}

/**
 * The month of a calendar day for a narrow place: “Sept.”, with its year “Sept. 2026”.
 *
 * @param locale UI language (`i18n.locale`).
 */
export function formatMonth(plainDate: Temporal.PlainDate, locale: string, { hasYear }: { hasYear: boolean }): string {
  const monthAndYear = plainDate.toLocaleString(toIntlLocale(locale), { month: "short", year: "numeric" });
  // Taken from the text with the year: German writes “Juli” there, but “Jul” for a month asked for alone.
  return hasYear ? monthAndYear : monthAndYear.replace(` ${plainDate.year}`, "");
}

/**
 * A moment for display, in the computer's own time: “29.11.2026, 18:40” in German.
 *
 * @param iso ISO text. With a zone (“…Z”) it is an instant and shown in local time; without one it already is local.
 * @param locale UI language (`i18n.locale`).
 * @param seconds Whether the seconds are shown (the change log) or not (a list of backups).
 * @returns The formatted moment; the input unchanged if it is no such text.
 */
export function formatDateTime(iso: string, locale: string, seconds = false): string {
  try {
    const plainDateTime = /Z|[+-]\d\d:?\d\d$/.test(iso)
      ? Temporal.Instant.from(iso).toZonedDateTimeISO(Temporal.Now.timeZoneId()).toPlainDateTime()
      : Temporal.PlainDateTime.from(iso);
    return plainDateTime.toLocaleString(toIntlLocale(locale), {
      day: "2-digit",
      month: "2-digit",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
      second: seconds ? "2-digit" : undefined,
    });
  } catch {
    return iso;
  }
}

/**
 * The size of a file for display: “4,2 MB” in German, “4.2 MB” in English; small files in kB.
 *
 * @param bytes Size in bytes.
 * @param locale UI language (`i18n.locale`).
 */
export function formatBytes(bytes: number, locale: string): string {
  const [unit, size] = bytes >= 1e9 ? ["gigabyte", 1e9] : bytes >= 1e6 ? ["megabyte", 1e6] : ["kilobyte", 1e3];
  return new Intl.NumberFormat(toIntlLocale(locale), { style: "unit", unit, maximumFractionDigits: 1 }).format(
    bytes / size,
  );
}

/**
 * The estimated size of an export, which is mostly its montage video: in GB also below one (“0,6 GB” in German, “0.6
 * GB” in English), so that sessions and quality levels compare at a glance; only small ones as `formatBytes` writes
 * them.
 *
 * @param bytes Size in bytes.
 * @param locale UI language (`i18n.locale`).
 */
export function formatExportSize(bytes: number, locale: string): string {
  if (bytes < SMALLEST_EXPORT_IN_GIGABYTES) return formatBytes(bytes, locale);
  const gigabyteFormat = { style: "unit", unit: "gigabyte", maximumFractionDigits: 1 } as const;
  return new Intl.NumberFormat(toIntlLocale(locale), gigabyteFormat).format(bytes / 1e9);
}

/**
 * Formats a short duration as a number of seconds, as the language writes numbers: “0,1” or “+0,30” in German, “0.1”
 * or “+0.30” in English. Without the unit, which the sentence around it writes (“auf 0,1 s genau”), since `Intl`
 * would write “Sek.” where the design has “s”. For what is shorter than a clock's digits can show: a ± uncertainty
 * (`formatUncertainty`), a move in fine alignment.
 *
 * @param durationMs The duration in milliseconds; rounded to whole milliseconds.
 * @param locale The UI language (`i18n.locale`).
 * @param options Decimals and sign; without them up to three decimals, and a sign only for a negative number.
 */
export function formatSecondsDigits(durationMs: number, locale: string, options: SecondsDigitsOptions = {}): string {
  const seconds = Temporal.Duration.from({ milliseconds: Math.round(durationMs) }).total("seconds");
  return new Intl.NumberFormat(toIntlLocale(locale), options).format(seconds);
}

/**
 * Formats a duration as a clock shows it: “13:02” below an hour, “2:29:00” from one hour on. Without fractions it
 * reads the same in every language; with them the decimal sign follows the language (“2:47,3” in German, “2:47.3”
 * in English), as fine alignment shows how far a clock is off. Hours keep counting past 24; they do not turn into
 * days (unlike `formatDuration` in `@feldspur/core/time`, which writes German day names for the work log).
 *
 * `Intl.DurationFormat` with `style: "digital"` cannot do this: it writes “00:12” below an hour, and with days
 * it gives no usable text (“1 Tag:12:00”). So Temporal splits the duration and the digits are put together here.
 *
 * @param durationMs The duration in milliseconds. A negative duration is written without its minus sign; whoever shows
 *   it says in words whether it is ahead or behind.
 * @param fraction Leave out for whole seconds.
 */
export function formatDurationDigits(durationMs: number, fraction?: DurationFractionOptions): string {
  const fractionDigits = fraction?.fractionDigits ?? 0;
  if (!fraction || fractionDigits === 0) return formatClockDigits(toDurationParts(durationMs, "hour"));
  const unitsPerSecond = 10 ** fractionDigits;
  const totalUnits = Math.round((Math.abs(durationMs) / SECOND_DURATION_MS) * unitsPerSecond);
  const wholeSecondsMs = Math.floor(totalUnits / unitsPerSecond) * SECOND_DURATION_MS;
  const decimalSign =
    new Intl.NumberFormat(fraction.locale).formatToParts(0.5).find((part) => part.type === "decimal")?.value ?? ".";
  const fractionText = String(totalUnits % unitsPerSecond).padStart(fractionDigits, "0");
  return `${formatClockDigits(toDurationParts(wholeSecondsMs, "hour"))}${decimalSign}${fractionText}`;
}

/**
 * Formats a duration with its hours always written: “0:00:04”, “0:18:51”, “2:29:00”. For a point in a recording that
 * stands where it could be taken for a time of day: “0:04” reads like four minutes past midnight, “0:00:04” does not.
 * Hours keep counting past 24, as in `formatDurationDigits`.
 *
 * @param durationMs The duration in milliseconds; written without its sign.
 */
export function formatDurationDigitsWithHours(durationMs: number): string {
  const { hours, minutes, seconds } = toDurationParts(durationMs, "hour");
  return `${hours}:${padTwoDigits(minutes)}:${padTwoDigits(seconds)}`;
}

/**
 * Formats a duration like `formatDurationDigits`, but with whole days named in front (“1 Tag 0:12” in German,
 * “1 day 0:12” in English). For how far a clock is off, since a clock that is a day off was set to a wrong date, and
 * for how far files move when such an offset changes.
 *
 * @param durationMs The duration in milliseconds; written without its sign, as in `formatDurationDigits`.
 * @param locale The UI language (`i18n.locale`).
 */
export function formatDurationDigitsWithDays(durationMs: number, locale: string): string {
  const parts = toDurationParts(durationMs, "day");
  const clockDigits = formatClockDigits(parts);
  if (parts.days === 0) return clockDigits;
  // Without grouping: the field “Abweichung” reads the text back, and “1.000 Tage” would be no number to it.
  const dayCount = new Intl.NumberFormat(locale, {
    style: "unit",
    unit: "day",
    unitDisplay: "long",
    useGrouping: false,
  }).format(parts.days);
  return `${dayCount} ${clockDigits}`;
}

/**
 * Formats a duration as a clock shows it, followed by the unit its first digits count: “19:04 Min.” below an hour,
 * “1:19:04 Std.” from one hour on (“19:04 min”, “1:19:04 h” in English). For a length or a shift that stands in a
 * sentence (“Kamera Stativ · 19:04 Min.”, “rückt 1:03 Min. später”). Without its sign, as `formatDurationDigits`.
 *
 * @param durationMs The duration in milliseconds.
 * @param i18n The catalog of the UI language.
 */
export function formatDurationWithUnit(durationMs: number, i18n: I18n): string {
  const parts = toDurationParts(durationMs, "hour");
  return formatWithUnit(formatClockDigits(parts), parts.hours > 0, i18n);
}

/**
 * Formats a duration like `formatDurationDigitsWithDays`, followed by the unit of the digits after the days: “1 Tag
 * 0:12 Min.”, “1:00:12 Std.” (a camera set to another time zone is off by whole hours). For how far files move when a
 * clock's offset changes.
 *
 * @param durationMs The duration in milliseconds; written without its sign.
 * @param i18n The catalog of the UI language.
 */
export function formatDurationWithDaysAndUnit(durationMs: number, i18n: I18n): string {
  const parts = toDurationParts(durationMs, "day");
  return formatWithUnit(formatDurationDigitsWithDays(durationMs, i18n.locale), parts.hours > 0, i18n);
}

/**
 * Formats a duration with short unit names, for summaries: “3 Std. 4 Min.” in German, “3 hr 4 min” in English, with a
 * space and no comma between the units (design, room “Ausgabe”; Zuri, 26.12.2026). Rounded to whole minutes; a duration
 * under one minute is given in seconds. Its spaces do not break, so that number and unit never stand on two lines.
 *
 * @param durationMs The duration in milliseconds.
 * @param locale The UI language (`i18n.locale`).
 */
export function formatDurationShort(durationMs: number, locale: string): string {
  const wholeSeconds = Temporal.Duration.from({ seconds: Math.round(durationMs / SECOND_DURATION_MS) });
  const duration =
    Temporal.Duration.compare(wholeSeconds, { minutes: 1 }) < 0
      ? wholeSeconds
      : wholeSeconds.round({ largestUnit: "hour", smallestUnit: "minute" });
  const durationFormat = new Intl.DurationFormat(toIntlLocale(locale), { style: "short" });
  // Unit by unit: formatted as one duration, the units come as a list with commas (“3 Std., 4 Min.”).
  const unitTexts = SHORT_DURATION_UNITS.filter((unit) => duration[unit] !== 0).map((unit) =>
    durationFormat.format({ [unit]: duration[unit] }),
  );
  const durationText = unitTexts.length ? unitTexts.join(" ") : durationFormat.format(duration);
  return durationText.replaceAll(" ", NO_BREAK_SPACE);
}

/**
 * Formats short labels of files as a list in the UI language: “V-04 und V-05”, “V-01, V-02 und V-03” (“V-04 and
 * V-05” in English). More than three are cut after the third with “…”.
 *
 * @param labels The labels in the order they are named; an empty list gives the empty string.
 * @param locale The UI language (`i18n.locale`).
 */
export function formatLabelList(labels: readonly string[], locale: string): string {
  if (labels.length > MAX_NAMED_LABELS) return `${labels.slice(0, MAX_NAMED_LABELS).join(", ")} …`;
  return new Intl.ListFormat(locale, { type: "conjunction" }).format(labels);
}

/**
 * Splits a duration into whole units up to `largestUnit`, rounded to whole seconds; without its sign.
 *
 * @param durationMs The duration in milliseconds.
 * @param largestUnit The largest unit that counts on: hours keep counting past 24 with `"hour"`.
 */
// union: the two largest units of `Temporal.Duration.round` the formats here count up to
function toDurationParts(durationMs: number, largestUnit: "day" | "hour") {
  return Temporal.Duration.from({ milliseconds: Math.abs(durationMs) }).round({ largestUnit, smallestUnit: "second" });
}

/** Hours, minutes and seconds as a clock shows them: “13:02”, or “2:29:00” from one hour on. */
function formatClockDigits({ hours, minutes, seconds }: Temporal.Duration) {
  return hours > 0
    ? `${hours}:${padTwoDigits(minutes)}:${padTwoDigits(seconds)}`
    : `${minutes}:${padTwoDigits(seconds)}`;
}

/** Two digits: 4 → “04”. */
function padTwoDigits(value: number) {
  return String(value).padStart(2, "0");
}

/** Puts the unit behind the digits of a duration: hours when they count hours, minutes otherwise. */
function formatWithUnit(durationDigits: string, isHours: boolean, i18n: I18n): string {
  return isHours
    ? i18n._(
        msg({
          comment:
            "A duration of an hour or more with its unit; {durationDigits}: hours, minutes and seconds like 1:19:04",
          message: `${durationDigits} Std.`,
        }),
      )
    : i18n._(
        msg({
          comment: "A duration below an hour with its unit; {durationDigits}: minutes and seconds like 19:04",
          message: `${durationDigits} Min.`,
        }),
      );
}
