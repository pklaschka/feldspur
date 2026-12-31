/**
 * What the ruler of the time axis names at which zoom: every half minute from close by, whole years on an axis over
 * many. Pure functions without React or DOM. Days, weeks, months and years follow the calendar, so a line stands on the
 * first of a month however long the one before it was.
 */
import {
  toMilliseconds,
  toPlainDateString,
  toPlainDateTime,
  toPlainDateTimeMs,
  toPlainTimeString,
  type PlainDateTimeMs,
} from "@feldspur/core/time";
import { formatDate, formatMonth } from "../../../i18n/index.ts";
import { isAcrossDays } from "../../../session/index.ts";
import { type AxisRange, getTickPlainDateTimeMsList } from "../../../model/index.ts";

/** The distance between two ticks of the ruler. */
export interface TickStep {
  /** What of the calendar it counts in; `null` for a step within the day. */
  calendarUnit: keyof typeof CALENDAR_STEP_STARTS | null;
  /** How many of the unit lie between two ticks; 1 within the day. */
  unitCount: number;
  /** How long the step is; for months and years about, as they differ. */
  durationMs: number;
}

/** The blocks of ticks the ruler draws, counted from the epoch of `PlainDateTimeMs`. */
export interface TickBlocks {
  firstBlockIndex: number;
  lastBlockIndex: number;
}

/** Two ticks stand at least this far apart, so their labels never touch: a time (“10:00”) or a date (“01.01.2027”). */
const TIME_TICK_MIN_DISTANCE_PX = 64;
const DATE_TICK_MIN_DISTANCE_PX = 72;

/**
 * The units of the calendar, each with the day a step of `unitCount` of them begins on that holds a given day. As
 * `Temporal` names them in a duration.
 */
const CALENDAR_STEP_STARTS = {
  days: (date) => date,
  /** Weeks begin on Monday. */
  weeks: (date) => date.subtract({ days: date.dayOfWeek - 1 }),
  /** Quarters and halves of a year begin with it. */
  months: (date, unitCount) => date.with({ day: 1, month: date.month - ((date.month - 1) % unitCount) }),
  /** Decades begin with the years that end in 0. */
  years: (date, unitCount) => date.with({ day: 1, month: 1, year: date.year - (date.year % unitCount) }),
} as const satisfies Record<string, (date: Temporal.PlainDate, unitCount: number) => Temporal.PlainDate>;

const MONTH_DURATION_DAYS = 30;
const YEAR_DURATION_DAYS = 365;

/** The steps of the ruler, from close to far. */
const TICK_STEPS: readonly TickStep[] = [
  ...[{ seconds: 30 }, { minutes: 1 }, { minutes: 2 }, { minutes: 5 }, { minutes: 10 }, { minutes: 15 }].map(
    toTimeStep,
  ),
  ...[{ minutes: 30 }, { hours: 1 }, { hours: 2 }, { hours: 4 }, { hours: 12 }].map(toTimeStep),
  { calendarUnit: "days", unitCount: 1, durationMs: toMilliseconds({ days: 1 }) },
  { calendarUnit: "weeks", unitCount: 1, durationMs: toMilliseconds({ days: 7 }) },
  ...[1, 3, 6].map((monthCount): TickStep => ({
    calendarUnit: "months",
    unitCount: monthCount,
    durationMs: toMilliseconds({ days: monthCount * MONTH_DURATION_DAYS }),
  })),
  ...[1, 2, 5, 10, 50, 100].map((yearCount): TickStep => ({
    calendarUnit: "years",
    unitCount: yearCount,
    durationMs: toMilliseconds({ days: yearCount * YEAR_DURATION_DAYS }),
  })),
];

/** So many ticks of the ruler are drawn together (`getDrawnTickBlocks`): at least the width of a usual window. */
const TICKS_PER_BLOCK = 20;

/** The step of the ruler at a zoom: the smallest whose labels do not touch. The same object for the same step. */
export function getTickStep(pxPerMinute: number): TickStep {
  const pxPerMs = pxPerMinute / toMilliseconds({ minutes: 1 });
  return (
    TICK_STEPS.find(
      ({ calendarUnit, durationMs }) =>
        durationMs * pxPerMs >= (calendarUnit === null ? TIME_TICK_MIN_DISTANCE_PX : DATE_TICK_MIN_DISTANCE_PX),
    ) ?? TICK_STEPS.at(-1)!
  );
}

/**
 * Which ticks the ruler draws: those in sight and some on both sides, however long the axis is. An axis over years has
 * hundreds of thousands of them, and drawing them all made every step of the zoom take up to seconds. Cut into blocks
 * of time, so that scrolling draws anew only when it reaches the next block.
 *
 * @param visibleRange From when to when the axis is in sight.
 * @returns The first and last block drawn; `getTickBlockRange` says from when to when they reach.
 */
export function getDrawnTickBlocks(visibleRange: AxisRange, tickStep: TickStep): TickBlocks {
  const blockDurationMs = tickStep.durationMs * TICKS_PER_BLOCK;
  return {
    firstBlockIndex: Math.floor(visibleRange.startPlainDateTimeMs / blockDurationMs) - 1,
    lastBlockIndex: Math.floor(visibleRange.endPlainDateTimeMs / blockDurationMs) + 1,
  };
}

/** The part of the axis the blocks of ticks cover. */
export function getTickBlockRange(
  axisRange: AxisRange,
  { firstBlockIndex, lastBlockIndex }: TickBlocks,
  tickStep: TickStep,
): AxisRange {
  const blockDurationMs = tickStep.durationMs * TICKS_PER_BLOCK;
  return {
    startPlainDateTimeMs: Math.max(axisRange.startPlainDateTimeMs, firstBlockIndex * blockDurationMs),
    endPlainDateTimeMs: Math.min(axisRange.endPlainDateTimeMs, (lastBlockIndex + 1) * blockDurationMs),
  };
}

/** The moments the ruler names within a stretch of time: round times of day, midnights, Mondays, firsts of a month. */
export function getRulerTicks(range: AxisRange, { calendarUnit, unitCount, durationMs }: TickStep): PlainDateTimeMs[] {
  if (calendarUnit === null) return getTickPlainDateTimeMsList(range, durationMs);
  const ticks: PlainDateTimeMs[] = [];
  const firstDate = CALENDAR_STEP_STARTS[calendarUnit](
    toPlainDateTime(range.startPlainDateTimeMs).toPlainDate(),
    unitCount,
  );
  for (let stepIndex = 0; ; stepIndex++) {
    const tick = toPlainDateTimeMs(firstDate.add({ [calendarUnit]: stepIndex * unitCount }).toPlainDateTime());
    if (tick >= range.endPlainDateTimeMs) return ticks;
    if (tick >= range.startPlainDateTimeMs) ticks.push(tick);
  }
}

/**
 * What the ruler writes at a tick: the time of day, the day, the month or the year, as its step counts. Where a day
 * begins between times, the day (“15.09.”); where a year begins between days or months, the year with it
 * (“Jan. 2027”). An axis on one day, or on one nobody knows yet, has times only.
 *
 * @param locale UI language (`i18n.locale`).
 */
export function formatRulerTick(
  tickPlainDateTimeMs: PlainDateTimeMs,
  { calendarUnit, durationMs }: TickStep,
  axisRange: AxisRange,
  locale: string,
): string {
  const plainDateTime = toPlainDateTime(tickPlainDateTimeMs);
  const isMidnight = plainDateTime.toPlainTime().equals(new Temporal.PlainTime());
  if (!isAcrossDays(axisRange) || !isMidnight) {
    return toPlainTimeString(tickPlainDateTimeMs, {
      smallestUnit: plainDateTime.second === 0 ? "minute" : "second",
    });
  }
  const plainDateString = toPlainDateString(tickPlainDateTimeMs);
  if (calendarUnit === null) return formatDate(plainDateString, locale, { isShort: true });
  if (calendarUnit === "years") return String(plainDateTime.year);
  const isFirstTickOfYear = toPlainDateTime(tickPlainDateTimeMs - durationMs).year !== plainDateTime.year;
  if (calendarUnit === "months") {
    return formatMonth(plainDateTime.toPlainDate(), locale, { hasYear: isFirstTickOfYear });
  }
  return isFirstTickOfYear
    ? formatDate(plainDateString, locale)
    : formatDate(plainDateString, locale, { isShort: true });
}

/** A step within the day. */
function toTimeStep(duration: { hours?: number; minutes?: number; seconds?: number }): TickStep {
  return { calendarUnit: null, unitCount: 1, durationMs: toMilliseconds(duration) };
}
