/**
 * How a moment of a session reads where the whole session is shown in one line. Most sessions lie on one day, and the
 * time alone says enough; one that goes past midnight needs the day in front (“14.09. 12:29”).
 */
import { toPlainDateString } from "@feldspur/core/time";
import { formatDay } from "../i18n/index.ts";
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
    ? `${formatDayOfMoment(plainDateTimeMs, locale)}\u00a0${plainTimeString}`
    : plainTimeString;
}

/** The day of a moment without its year: “14.09.”. */
export function formatDayOfMoment(plainDateTimeMs: number, locale: string) {
  return formatDay(toPlainDateString(plainDateTimeMs), locale);
}

/** Whether a stretch of time begins on one day and ends on another. */
function isAcrossDays({ startPlainDateTimeMs, endPlainDateTimeMs }: AxisRange) {
  return toPlainDateString(startPlainDateTimeMs) !== toPlainDateString(endPlainDateTimeMs);
}
