/**
 * Dates, times and sizes as the UI writes them, in the UI language. Calendar days travel as ISO text (“2026-09-14”) and are read with
 * `Temporal`, so no time zone can shift them by a day.
 */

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

/** Two digits: 4 → “04”. */
const padTwoDigits = (value: number) => String(value).padStart(2, "0");

/** How `formatDurationDigits` writes fractions of a second. */
export interface DurationFractionOptions {
  /** How many digits follow the seconds: 1 writes tenths (“2:47,3”). */
  fractionDigits: number;
  /** The UI language (`i18n.locale`); it decides the decimal sign. */
  locale: string;
}

/**
 * Formats a duration as a clock shows it: “13:02” below an hour, “2:29:00” from one hour on. Without fractions it
 * reads the same in every language; with them the decimal sign follows the language (“2:47,3” in German, “2:47.3”
 * in English), as fine alignment shows how far a clock is off. Hours keep counting past 24; they do not turn into
 * days (unlike `formatDuration` in `@feldspur/core/time`, which writes German day names for the work log).
 *
 * @param durationMs The duration in milliseconds. A negative duration is written without its minus sign; whoever shows it
 *   says in words whether it is ahead or behind.
 * @param fraction Leave out for whole seconds.
 */
export function formatDurationDigits(durationMs: number, fraction?: DurationFractionOptions): string {
  const fractionDigits = fraction?.fractionDigits ?? 0;
  const unitsPerSecond = 10 ** fractionDigits;
  const totalUnits = Math.round((Math.abs(durationMs) / 1000) * unitsPerSecond);
  const totalSeconds = Math.floor(totalUnits / unitsPerSecond);
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor(totalSeconds / 60) % 60;
  const seconds = totalSeconds % 60;
  const wholeSecondsDigits =
    hours > 0 ? `${hours}:${padTwoDigits(minutes)}:${padTwoDigits(seconds)}` : `${minutes}:${padTwoDigits(seconds)}`;
  if (!fraction || fractionDigits === 0) return wholeSecondsDigits;
  const decimalSign =
    new Intl.NumberFormat(fraction.locale).formatToParts(0.5).find((part) => part.type === "decimal")?.value ?? ".";
  return `${wholeSecondsDigits}${decimalSign}${String(totalUnits % unitsPerSecond).padStart(fractionDigits, "0")}`;
}

/** One day in seconds, for offsets that span whole days. */
const DAY_SECONDS = 24 * 60 * 60;

/**
 * Formats how far a clock is off: like `formatDurationDigits`, but whole days are named (“1 Tag 0:12” in German,
 * “1 day 0:12” in English), because a clock that is a day off stood on a wrong date.
 *
 * @param durationMs The offset in milliseconds; written without its sign, as in `formatDurationDigits`.
 * @param locale The UI language (`i18n.locale`).
 */
export function formatOffsetDigits(durationMs: number, locale: string): string {
  const totalSeconds = Math.round(Math.abs(durationMs) / 1000);
  const days = Math.floor(totalSeconds / DAY_SECONDS);
  const restDigits = formatDurationDigits((totalSeconds % DAY_SECONDS) * 1000);
  if (days === 0) return restDigits;
  // Without grouping: the field “Abweichung” reads the text back, and “1.000 Tage” would be no number to it.
  const dayCount = new Intl.NumberFormat(locale, {
    style: "unit",
    unit: "day",
    unitDisplay: "long",
    useGrouping: false,
  }).format(days);
  return `${dayCount} ${restDigits}`;
}

/**
 * Formats a duration with short unit names, for summaries: “3 Std., 4 Min.” in German, “3 hr, 4 min” in English.
 * Rounded to whole minutes; a duration under one minute is given in seconds.
 *
 * @param durationMs The duration in milliseconds.
 * @param locale The UI language (`i18n.locale`).
 */
export function formatDurationShort(durationMs: number, locale: string): string {
  const totalSeconds = Math.round(durationMs / 1000);
  const totalMinutes = Math.round(totalSeconds / 60);
  const parts =
    totalSeconds < 60
      ? { seconds: totalSeconds }
      : { hours: Math.floor(totalMinutes / 60), minutes: totalMinutes % 60 };
  return new Intl.DurationFormat(toIntlLocale(locale), { style: "short" }).format(parts);
}
