/**
 * Dates as the UI writes them, in the UI language. Calendar days travel as ISO text (“2026-09-14”) and are read with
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
