/**
 * Dates as the UI writes them, in the UI language. Calendar days travel as ISO text (“2026-09-14”) and are read with
 * `Temporal`, so no time zone can shift them by a day.
 */

/**
 * A calendar day for display: “14.09.2026” in German, “14 Sept 2026” in English.
 *
 * @param isoDate Calendar day as ISO text, “2026-09-14”.
 * @param locale UI language (`i18n.locale`).
 * @returns The formatted day; the input unchanged if it is not a calendar day.
 */
export function formatDate(isoDate: string, locale: string): string {
  try {
    // British English: day before month, as in German, and the month as a word so the order cannot be misread.
    return Temporal.PlainDate.from(isoDate).toLocaleString(locale === "en" ? "en-GB" : locale, {
      day: "2-digit",
      month: locale === "de" ? "2-digit" : "short",
      year: "numeric",
    });
  } catch {
    return isoDate;
  }
}
