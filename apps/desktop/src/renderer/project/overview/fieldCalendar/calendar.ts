/**
 * Arithmetic for the field calendar: days, groups by place, position and clock time on the axis. Without UI; the axis
 * itself and the saved graphic come from `packages/media/src/dataset/field-calendar.shared.ts`.
 *
 * Two ways of counting time meet here. The marks of a session carry times as the timeline counts them (session time,
 * `PlainDateTimeMs`). The axis counts clock times: ms since midnight of each session's own date, so all days share it.
 * A clock time may be negative (the evening before) or above 24 h (the night after). `getDayStart(date)` converts
 * between the two.
 */
import { toMilliseconds } from "@feldspur/core/time";
import { getCalendarAxis, getDayStart, formatHourLabel, type CalendarDay } from "@feldspur/media/field-calendar";
import type { OverviewSession } from "../../../../shared/api/index.ts";

/**
 * The calendar's axis, shared by all rows: its first and last clock time (`startFromDayStartMs`, `endFromDayStartMs`,
 * ms since midnight, on full hours) and the clock times that get a line and a label (`ticks`: every hour, or every
 * second or third on a wide axis).
 */
export type Axis = ReturnType<typeof getCalendarAxis>;

/** What the field calendar needs of each session, also for the graphic. */
export function getCalendarDays(sessions: readonly OverviewSession[]): CalendarDay[] {
  return sessions.map((session) => ({
    date: session.date,
    isDateUnknown: session.isDateUnknown,
    title: session.title,
    place: session.place,
    marks: session.marks,
  }));
}

/**
 * The sessions by place.
 *
 * @returns One group per place in the order of each place's first day, the group without a place last; inside a
 *   group the sessions keep their order.
 */
export function groupSessionsByPlace(
  sessions: readonly OverviewSession[],
): { place: string; sessions: OverviewSession[] }[] {
  const sessionsByPlace = new Map<string, OverviewSession[]>();
  for (const session of sessions) {
    const place = session.place.trim();
    sessionsByPlace.set(place, [...(sessionsByPlace.get(place) ?? []), session]);
  }
  return [...sessionsByPlace.entries()]
    .sort(([placeA], [placeB]) => Number(placeA === "") - Number(placeB === ""))
    .map(([place, placeSessions]) => ({ place, sessions: placeSessions }));
}

/**
 * “10:42” for a clock time; past midnight “+1 02:15”, before it “-1 23:30”, as on the axis. Shown above the pointer.
 *
 * @param fromDayStartMs Time of day in ms since midnight of the session's date.
 */
export function formatFromDayStartMsLabel(fromDayStartMs: number): string {
  const sinceMidnight = Temporal.Duration.from({ milliseconds: Math.trunc(fromDayStartMs) });
  const wholeHours = Math.floor(sinceMidnight.total("hours"));
  // `PlainTime` wraps around midnight, so the evening before (negative) also gets its minute of the hour.
  const minuteOfHour = Temporal.PlainTime.from("00:00").add(sinceMidnight).minute;
  return `${formatHourLabel(toMilliseconds({ hours: wholeHours }))}:${String(minuteOfHour).padStart(2, "0")}`;
}

/**
 * Place of a clock time on the axis, in percent of its width: 0 at `axis.startFromDayStartMs`, 100 at
 * `axis.endFromDayStartMs`. On an axis from 8:00 to 18:00, 13:00 lies at 50. Places the marks in the
 * tracks and the hours above them.
 *
 * @param fromDayStartMs Time of day in ms since midnight of the session's date.
 */
export function getAxisPercent(axis: Axis, fromDayStartMs: number): number {
  return ((fromDayStartMs - axis.startFromDayStartMs) / (axis.endFromDayStartMs - axis.startFromDayStartMs)) * 100;
}

/**
 * The point on the timeline (`PlainDateTimeMs`) a click into its track means.
 *
 * @param axisFraction Where in the track the click landed, as a fraction of the axis: 0 at its left edge, 1 at its
 *   right edge; `null` for the keyboard, which has no place.
 * @returns The point as the timeline counts it (`PlainDateTimeMs`: date and time of day); for the keyboard the
 *   session's first mark, and `undefined` when there is none.
 */
export function getPlainDateTimeMsAt(
  session: OverviewSession,
  axis: Axis,
  axisFraction: number | null,
): number | undefined {
  if (axisFraction !== null)
    return (
      getDayStart(session.date) +
      axis.startFromDayStartMs +
      axisFraction * (axis.endFromDayStartMs - axis.startFromDayStartMs)
    );
  const firstMarkPlainDateTimeMs = Math.min(...session.marks.map((mark) => mark.startPlainDateTimeMs));
  return Number.isFinite(firstMarkPlainDateTimeMs) ? firstMarkPlainDateTimeMs : undefined;
}
