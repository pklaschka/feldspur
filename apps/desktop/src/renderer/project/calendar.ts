/**
 * Arithmetic for the field calendar: days, groups by place, position and clock time on the axis. Without UI; the axis
 * itself and the saved graphic come from `packages/media/src/field-calendar.ts`.
 */
import { calendarAxis, dayStart, hourLabel, type CalendarDay } from "@feldspur/media/field-calendar";
import type { OverviewSession } from "../../shared/api.ts";

/** What the field calendar needs of each session, also for the graphic. */
export function calendarDays(sessions: readonly OverviewSession[]): CalendarDay[] {
  return sessions.map((s) => ({ date: s.date, title: s.title, place: s.place, marks: s.marks }));
}

/**
 * The sessions by place.
 *
 * @returns One group per place in the order of each place's first day, the group without a place last; inside a
 *   group the sessions keep their order.
 */
export function placeGroups(sessions: readonly OverviewSession[]): { place: string; sessions: OverviewSession[] }[] {
  const by = new Map<string, OverviewSession[]>();
  for (const session of sessions) {
    const key = session.place.trim();
    by.set(key, [...(by.get(key) ?? []), session]);
  }
  return [...by.entries()]
    .sort(([a], [b]) => Number(a === "") - Number(b === ""))
    .map(([place, list]) => ({ place, sessions: list }));
}

/** The calendar's axis: clock times as ms since midnight (`fromMs`, `toMs`) and the ticks of the full hours. */
export type Axis = ReturnType<typeof calendarAxis>;

/**
 * “10:42” for a time of day in ms since midnight; past midnight “+1 02:15”, as on the axis.
 */
export function clockLabel(ms: number): string {
  const minutes = Math.floor(ms / 60_000);
  return `${hourLabel(Math.floor(minutes / 60) * 3_600_000)}:${String(((minutes % 60) + 60) % 60).padStart(2, "0")}`;
}

/** Position of a time of day (ms since midnight) on the axis, in percent of its width. */
export function position(axis: Axis, ms: number): number {
  return ((ms - axis.fromMs) / (axis.toMs - axis.fromMs)) * 100;
}

/**
 * The clock time a click into a session's track means.
 *
 * @param share Where in the track the click landed, 0 (left edge) to 1; `null` for the keyboard, which has no place.
 * @returns The time as the timeline counts it (ms, local); for the keyboard the session's first mark, and
 *   `undefined` when there is none.
 */
export function clockAt(session: OverviewSession, axis: Axis, share: number | null): number | undefined {
  if (share !== null) return dayStart(session.date) + axis.fromMs + share * (axis.toMs - axis.fromMs);
  const first = Math.min(...session.marks.map((mark) => mark.fromMs));
  return Number.isFinite(first) ? first : undefined;
}
