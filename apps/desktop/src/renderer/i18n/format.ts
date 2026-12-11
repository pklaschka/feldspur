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
export function intlLocale(locale: string): string {
  return locale === "en" ? "en-GB" : locale;
}

/**
 * A calendar day for display: “14.09.2026” in German, “14 Sept 2026” in English.
 *
 * @param isoDate Calendar day as ISO text, “2026-09-14”.
 * @param locale UI language (`i18n.locale`).
 * @returns The formatted day; the input unchanged if it is not a calendar day.
 */
export function formatDate(isoDate: string, locale: string): string {
  try {
    // In English the month as a word, so the order cannot be misread.
    return Temporal.PlainDate.from(isoDate).toLocaleString(intlLocale(locale), {
      day: "2-digit",
      month: locale === "de" ? "2-digit" : "short",
      year: "numeric",
    });
  } catch {
    return isoDate;
  }
}

/**
 * A calendar day without its year, where the year goes without saying (sessions of one project): “14.09.” in German,
 * “14 Sept” in English.
 *
 * @param isoDate Calendar day as ISO text, “2026-09-14”.
 * @param locale UI language (`i18n.locale`).
 * @returns The formatted day; the input unchanged if it is not a calendar day.
 */
export function formatDay(isoDate: string, locale: string): string {
  try {
    const day = Temporal.PlainDate.from(isoDate);
    // `Intl` writes “14.9.” for a German day without year; the sessions list writes both digits.
    if (locale === "de") return `${pad(day.day)}.${pad(day.month)}.`;
    return day.toLocaleString(intlLocale(locale), { day: "numeric", month: "short" });
  } catch {
    return isoDate;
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
    const local = /Z|[+-]\d\d:?\d\d$/.test(iso)
      ? Temporal.Instant.from(iso).toZonedDateTimeISO(Temporal.Now.timeZoneId()).toPlainDateTime()
      : Temporal.PlainDateTime.from(iso);
    return local.toLocaleString(intlLocale(locale), {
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
  return new Intl.NumberFormat(intlLocale(locale), { style: "unit", unit, maximumFractionDigits: 1 }).format(
    bytes / size,
  );
}

const pad = (value: number) => String(value).padStart(2, "0");

/**
 * A length or an offset as digits: “13:02”, “2:29:00”. The same in every language; hours do not wrap into days.
 *
 * @param ms Length in ms; a negative one is written without its sign.
 */
export function formatSpan(ms: number): string {
  const seconds = Math.round(Math.abs(ms) / 1000);
  const [h, m, s] = [Math.floor(seconds / 3600), Math.floor(seconds / 60) % 60, seconds % 60];
  return h ? `${h}:${pad(m)}:${pad(s)}` : `${m}:${pad(s)}`;
}

/**
 * A length in words for a summary: “3 Std., 4 Min.” in German, “3 hrs, 4 mins” in English. Rounded to minutes;
 * below one minute in seconds.
 *
 * @param ms Length in ms.
 * @param locale UI language (`i18n.locale`).
 */
export function formatLength(ms: number, locale: string): string {
  const seconds = Math.round(ms / 1000);
  const minutes = Math.round(seconds / 60);
  const parts = seconds < 60 ? { seconds } : { hours: Math.floor(minutes / 60), minutes: minutes % 60 };
  return new Intl.DurationFormat(intlLocale(locale), { style: "short" }).format(parts);
}
