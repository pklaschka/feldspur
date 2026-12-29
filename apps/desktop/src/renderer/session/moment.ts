/**
 * How a moment of a session reads where the whole session is shown in one line. Most sessions lie on one day, and the
 * time alone says enough; one that goes past midnight needs the day in front (“14.09. 12:29”), and one whose files lie
 * in different years the year with it (“14.09.2026 12:29”). While nobody knows the session's date
 * (`AxisRange.isDateUnknown`), the time stands alone.
 */
import { toPlainDateString, toPlainDateTime } from "@feldspur/core/time";
import { formatDate } from "../i18n/index.ts";
import { toHourMinutePlainTimeString, type AxisRange } from "./axisRange.ts";

/**
 * A moment of a session as its hours and minutes, with the day in front if the session's content lies on several. Day
 * and time stay on one line (a no-break space).
 *
 * @param contentRange From when to when the session's content reaches (`getContentRange`).
 */
export function formatMoment(plainDateTimeMs: number, contentRange: AxisRange, locale: string): string {
  const plainTimeString = toHourMinutePlainTimeString(plainDateTimeMs);
  return isAcrossDays(contentRange)
    ? `${formatDateOfMoment(plainDateTimeMs, contentRange, locale)}\u00a0${plainTimeString}`
    : plainTimeString;
}

/**
 * The day of a moment: “14.09.”, with its year if the session's content lies in several (“14.09.2026”).
 *
 * @param contentRange From when to when the session's content reaches (`getContentRange`).
 */
export function formatDateOfMoment(plainDateTimeMs: number, contentRange: AxisRange, locale: string) {
  const plainDateString = toPlainDateString(plainDateTimeMs);
  return isAcrossYears(contentRange)
    ? formatDate(plainDateString, locale)
    : formatDate(plainDateString, locale, { isShort: true });
}

/** Whether a stretch of time begins on one day and ends on another, and both days are known. */
export function isAcrossDays({ startPlainDateTimeMs, endPlainDateTimeMs, isDateUnknown }: AxisRange) {
  return !isDateUnknown && toPlainDateString(startPlainDateTimeMs) !== toPlainDateString(endPlainDateTimeMs);
}

/** Whether a stretch of time begins in one year and ends in another. */
function isAcrossYears({ startPlainDateTimeMs, endPlainDateTimeMs }: AxisRange) {
  return toPlainDateTime(startPlainDateTimeMs).year !== toPlainDateTime(endPlainDateTimeMs).year;
}
