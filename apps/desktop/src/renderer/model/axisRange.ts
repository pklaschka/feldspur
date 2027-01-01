/**
 * The stretch of time a session's axis spans and where a moment lies on it, as every place needs it that draws the
 * session along the time: the time axis of the room “Zeitachse” and the minimap (`Minimap`). Pure
 * functions without React or DOM. Moments are `PlainDateTimeMs` (date and time at the session's place).
 */
import {
  MINUTE_DURATION_MS,
  toMilliseconds,
  toPlainDateString,
  toPlainDateTime,
  toPlainTimeString,
} from "@feldspur/core/time";
import type { SessionView } from "../../shared/api/index.ts";

/** The stretch of time the axis spans. */
export interface AxisRange {
  startPlainDateTimeMs: number;
  endPlainDateTimeMs: number;
  /**
   * Nobody knows the session's date yet (`FieldSession.isDateUnknown`): the times lie on the day the session
   * was created on, which no text may name (`formatMoment`).
   */
  isDateUnknown?: boolean;
}

/** Room before the first and after the last file, so nothing sticks to the edge. */
const RANGE_MARGIN_DURATION_MS = toMilliseconds({ minutes: 2 });
/**
 * An axis longer than this gets a share of its length as room instead: drawn as a whole, two minutes of it are less
 * than a pixel, and what lies at its two ends would be cut off.
 */
const LONG_RANGE_DURATION_MS = toMilliseconds({ days: 2 });
const LONG_RANGE_MARGIN_FRACTION = 0.01;
/** The axis starts and ends on a multiple of this, so the ruler begins with a round time. */
const RANGE_STEP_DURATION_MS = toMilliseconds({ minutes: 5 });

/** The minimap names at most this many times, however long the session is. */
const OVERVIEW_TICK_COUNT = 8;
/** The distances between two times on the minimap, up to a day; a longer session gets steps of whole days. */
const OVERVIEW_TICK_STEPS_MINUTES = [15, 30, 60, 120, 240, 480, 1440] as const;
const DAY_DURATION_MS = toMilliseconds({ days: 1 });

/** Digits behind the point of a percentage of the axis (`formatPercent`). */
const PERCENT_FRACTION_DIGITS = 8;

/**
 * The stretch of time the axis spans: the session's content (`getContentRange`) with a little room on both sides,
 * rounded outwards to five minutes.
 *
 * @returns `null` while nothing in the session has a position.
 */
export function getAxisRange(sessionView: Pick<SessionView, "session" | "sources" | "diaryEntries">): AxisRange | null {
  const contentRange = getContentRange(sessionView);
  return contentRange && getAxisRangeAround(contentRange);
}

/**
 * From when to when the session's content reaches: the start of the first and the end of the last thing with a
 * position (files and diary entries).
 *
 * @returns `null` while nothing in the session has a position.
 */
export function getContentRange(
  sessionView: Pick<SessionView, "session" | "sources" | "diaryEntries">,
): AxisRange | null {
  let startPlainDateTimeMs = Infinity;
  let endPlainDateTimeMs = -Infinity;
  const includeStretch = (stretchStartPlainDateTimeMs: number, stretchEndPlainDateTimeMs: number) => {
    startPlainDateTimeMs = Math.min(startPlainDateTimeMs, stretchStartPlainDateTimeMs);
    endPlainDateTimeMs = Math.max(endPlainDateTimeMs, stretchEndPlainDateTimeMs);
  };
  for (const source of sessionView.sources) {
    if (source.startPlainDateTimeMs !== null) {
      includeStretch(source.startPlainDateTimeMs, source.endPlainDateTimeMs ?? source.startPlainDateTimeMs);
    }
  }
  for (const diaryEntry of sessionView.diaryEntries) {
    if (diaryEntry.lookbackRange)
      includeStretch(diaryEntry.lookbackRange.startPlainDateTimeMs, diaryEntry.lookbackRange.endPlainDateTimeMs);
  }
  return Number.isFinite(startPlainDateTimeMs)
    ? { startPlainDateTimeMs, endPlainDateTimeMs, isDateUnknown: sessionView.session.isDateUnknown }
    : null;
}

/** The stretch of time an axis spans for a content range: with a little room on both sides, rounded to five minutes. */
export function getAxisRangeAround(contentRange: AxisRange): AxisRange {
  const contentDurationMs = getAxisDurationMs(contentRange);
  const marginDurationMs =
    contentDurationMs > LONG_RANGE_DURATION_MS
      ? contentDurationMs * LONG_RANGE_MARGIN_FRACTION
      : RANGE_MARGIN_DURATION_MS;
  return {
    ...contentRange,
    startPlainDateTimeMs:
      Math.floor((contentRange.startPlainDateTimeMs - marginDurationMs) / RANGE_STEP_DURATION_MS) *
      RANGE_STEP_DURATION_MS,
    endPlainDateTimeMs:
      Math.ceil((contentRange.endPlainDateTimeMs + marginDurationMs) / RANGE_STEP_DURATION_MS) * RANGE_STEP_DURATION_MS,
  };
}

/** How long the axis is. */
export function getAxisDurationMs(axisRange: AxisRange) {
  return axisRange.endPlainDateTimeMs - axisRange.startPlainDateTimeMs;
}

/**
 * Where a moment lies on the axis, as a fraction of its length: 0 at its start, 1 at its end. Moments outside give
 * fractions outside 0 … 1.
 */
export function getAxisFraction(axisRange: AxisRange, plainDateTimeMs: number) {
  return (plainDateTimeMs - axisRange.startPlainDateTimeMs) / getAxisDurationMs(axisRange);
}

/** The moment at a fraction of the axis; the reverse of `getAxisFraction`. */
export function getPlainDateTimeMsAtAxisFraction(axisRange: AxisRange, axisFraction: number) {
  return axisRange.startPlainDateTimeMs + axisFraction * getAxisDurationMs(axisRange);
}

/** The moment itself, or the nearer end of the range where it lies outside. */
export function clampToRange(range: AxisRange, plainDateTimeMs: number) {
  return Math.min(range.endPlainDateTimeMs, Math.max(range.startPlainDateTimeMs, plainDateTimeMs));
}

/**
 * A fraction of the axis written for the stylesheet: “12.5%”. With enough digits that a place on an axis over years,
 * millions of pixels wide, is still true to the pixel.
 */
export function formatPercent(axisFraction: number) {
  return `${Number((axisFraction * 100).toFixed(PERCENT_FRACTION_DIGITS))}%`;
}

/**
 * The distance between two times on the minimap (`Minimap`), which always shows the whole axis:
 * the smallest round step that names no more than a handful of times.
 */
export function getOverviewTickStepDurationMs(axisRange: AxisRange): number {
  const axisDurationMs = getAxisDurationMs(axisRange);
  const durationMinutes = axisDurationMs / MINUTE_DURATION_MS;
  const minutes = OVERVIEW_TICK_STEPS_MINUTES.find((step) => durationMinutes / step <= OVERVIEW_TICK_COUNT);
  if (minutes !== undefined) return minutes * MINUTE_DURATION_MS;
  return Math.ceil(axisDurationMs / DAY_DURATION_MS / OVERVIEW_TICK_COUNT) * DAY_DURATION_MS;
}

/** The times the ruler names, as `PlainDateTimeMs`: every multiple of the step inside the axis. */
export function getTickPlainDateTimeMsList(axisRange: AxisRange, tickStepDurationMs: number): number[] {
  const tickPlainDateTimeMsList: number[] = [];
  const firstTickPlainDateTimeMs = Math.ceil(axisRange.startPlainDateTimeMs / tickStepDurationMs) * tickStepDurationMs;
  for (
    let tickPlainDateTimeMs = firstTickPlainDateTimeMs;
    tickPlainDateTimeMs < axisRange.endPlainDateTimeMs;
    tickPlainDateTimeMs += tickStepDurationMs
  ) {
    tickPlainDateTimeMsList.push(tickPlainDateTimeMs);
  }
  return tickPlainDateTimeMsList;
}

/** Hours and minutes of a moment, as the ruler and the minimap write it: “10:00”. */
export function toHourMinutePlainTimeString(plainDateTimeMs: number) {
  return toPlainTimeString(plainDateTimeMs, { smallestUnit: "minute" });
}

/** Whether a stretch of time begins on one day and ends on another, and both days are known. */
export function isAcrossDays({ startPlainDateTimeMs, endPlainDateTimeMs, isDateUnknown }: AxisRange) {
  return !isDateUnknown && toPlainDateString(startPlainDateTimeMs) !== toPlainDateString(endPlainDateTimeMs);
}

/** Whether a stretch of time begins in one year and ends in another. */
export function isAcrossYears({ startPlainDateTimeMs, endPlainDateTimeMs }: AxisRange) {
  return toPlainDateTime(startPlainDateTimeMs).year !== toPlainDateTime(endPlainDateTimeMs).year;
}
