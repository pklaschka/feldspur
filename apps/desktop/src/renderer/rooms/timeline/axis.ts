/**
 * The arithmetic of the time axis: which stretch of time it spans, where a moment lies on it, how far one can zoom and
 * where a zoom leaves the visible stretch. Pure functions without React or DOM. Moments are `PlainDateTimeMs` (date and
 * time at the session's place), lengths on screen are CSS pixels, and the zoom is counted in pixels per minute.
 */
import {
  addDays,
  MINUTE_DURATION_MS,
  toMilliseconds,
  toPlainDateTime,
  toPlainDateTimeMs,
  toPlainTimeString,
} from "@feldspur/core/time";
import type { SessionView } from "../../../shared/api.ts";

/** Room before the first and after the last file, so nothing sticks to the edge. */
const RANGE_MARGIN_DURATION_MS = toMilliseconds({ minutes: 2 });
/** The axis starts and ends on a multiple of this, so the ruler begins with a round time. */
const RANGE_STEP_DURATION_MS = toMilliseconds({ minutes: 5 });

/** Closest zoom: this many pixels for a minute. */
export const MAX_PX_PER_MINUTE = 240;
/** Farthest zoom there is, even for a session of several days. */
const MIN_PX_PER_MINUTE = 0.2;
/** Two times on the ruler stand at least this far apart, so their labels never touch. */
const TICK_MIN_DISTANCE_PX = 64;
/** The distances between two times on the ruler, in minutes, from close to far. */
const TICK_STEPS_MINUTES = [1, 2, 5, 10, 15, 30, 60, 120, 240] as const;

/** What a wheel that counts in lines means by one line. */
const WHEEL_LINE_PX = 16;
/** How strongly a pixel of wheel travel zooms; a pinch arrives in much smaller steps and counts more. */
const WHEEL_GAIN = 0.0015;
const PINCH_GAIN = 0.01;

/** The stretch of time the axis spans. */
export interface AxisRange {
  startPlainDateTimeMs: number;
  endPlainDateTimeMs: number;
}

/**
 * From when to when the session's content reaches: the start of the first and the end of the last thing with a
 * position (files and diary entries).
 *
 * @returns `null` while nothing in the session has a position.
 */
export function getContentRange(sessionView: Pick<SessionView, "sources" | "diaryEntries">): AxisRange | null {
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
  return Number.isFinite(startPlainDateTimeMs) ? { startPlainDateTimeMs, endPlainDateTimeMs } : null;
}

/**
 * The stretch of time the axis spans: the session's content (`getContentRange`) with a little room on both sides,
 * rounded outwards to five minutes.
 *
 * @returns `null` while nothing in the session has a position.
 */
export function getAxisRange(sessionView: Pick<SessionView, "sources" | "diaryEntries">): AxisRange | null {
  const contentRange = getContentRange(sessionView);
  if (!contentRange) return null;
  return {
    startPlainDateTimeMs:
      Math.floor((contentRange.startPlainDateTimeMs - RANGE_MARGIN_DURATION_MS) / RANGE_STEP_DURATION_MS) *
      RANGE_STEP_DURATION_MS,
    endPlainDateTimeMs:
      Math.ceil((contentRange.endPlainDateTimeMs + RANGE_MARGIN_DURATION_MS) / RANGE_STEP_DURATION_MS) *
      RANGE_STEP_DURATION_MS,
  };
}

/** How long the axis is. */
const getAxisDurationMs = (axisRange: AxisRange) => axisRange.endPlainDateTimeMs - axisRange.startPlainDateTimeMs;

/**
 * Where a moment lies on the axis, as a fraction of its length: 0 at its start, 1 at its end. Moments outside give
 * fractions outside 0 … 1.
 */
export const getAxisFraction = (axisRange: AxisRange, plainDateTimeMs: number) =>
  (plainDateTimeMs - axisRange.startPlainDateTimeMs) / getAxisDurationMs(axisRange);

/** The moment at a fraction of the axis; the reverse of `getAxisFraction`. */
export const getPlainDateTimeMsAtAxisFraction = (axisRange: AxisRange, axisFraction: number) =>
  axisRange.startPlainDateTimeMs + axisFraction * getAxisDurationMs(axisRange);

/** A fraction of the axis written for the stylesheet: “12.5%”. */
export const formatPercent = (axisFraction: number) => `${Number((axisFraction * 100).toFixed(4))}%`;

/** How wide the whole axis is at a zoom. */
export const getAxisWidthPx = (axisRange: AxisRange, pxPerMinute: number) =>
  (getAxisDurationMs(axisRange) / MINUTE_DURATION_MS) * pxPerMinute;

/**
 * The zoom at which the whole axis just fits into the visible width; one cannot zoom out further.
 *
 * @param visibleWidthPx Width of the part of the tracks one sees, without their heads.
 */
export const getFitPxPerMinute = (axisRange: AxisRange, visibleWidthPx: number) =>
  Math.max(MIN_PX_PER_MINUTE, visibleWidthPx / (getAxisDurationMs(axisRange) / MINUTE_DURATION_MS));

/** A zoom kept between “everything fits” and the closest one. */
export const clampPxPerMinute = (pxPerMinute: number, fitPxPerMinute: number) =>
  Math.min(Math.max(pxPerMinute, fitPxPerMinute), Math.max(MAX_PX_PER_MINUTE, fitPxPerMinute));

/**
 * How far the tracks must be scrolled so that a moment stands at a place on screen, for instance under the pointer
 * while zooming.
 *
 * @param axisFraction Where the moment lies on the axis (`getAxisFraction`).
 * @param atPx Where it shall stand, counted from the left edge of the visible part of the tracks.
 * @returns The scroll position in pixels, never negative; the browser caps it at the far end by itself.
 */
export const getScrollLeftPx = (axisFraction: number, atPx: number, axisWidthPx: number) =>
  Math.max(0, axisFraction * axisWidthPx - atPx);

/**
 * The zoom as a position of the slider: 0 where everything fits, 1 at the closest zoom. Each step of the slider zooms
 * by the same factor, so it feels even at both ends.
 */
export function toSliderFraction(pxPerMinute: number, fitPxPerMinute: number): number {
  const logZoomRatio = Math.log(Math.max(MAX_PX_PER_MINUTE, fitPxPerMinute) / fitPxPerMinute);
  return logZoomRatio === 0 ? 0 : Math.log(pxPerMinute / fitPxPerMinute) / logZoomRatio;
}

/** The zoom at a position of the slider; the reverse of `toSliderFraction`. */
export const getPxPerMinuteAtSliderFraction = (sliderFraction: number, fitPxPerMinute: number) =>
  fitPxPerMinute * Math.pow(Math.max(MAX_PX_PER_MINUTE, fitPxPerMinute) / fitPxPerMinute, sliderFraction);

/**
 * By which factor one notch of the wheel zooms. A pinch on a trackpad arrives as wheel events with Ctrl in much
 * smaller steps, so it counts more per step.
 *
 * @param deltaY The wheel's travel; negative (away from the person) zooms in.
 * @param deltaMode Unit of `deltaY` as `WheelEvent.deltaMode` gives it: 0 pixels, 1 lines, 2 pages.
 * @param isPinch Whether Ctrl was down (or the gesture was a pinch).
 * @param pagePx What a page is, for `deltaMode` 2: the visible width.
 */
export function getWheelZoomFactor(deltaY: number, deltaMode: number, isPinch: boolean, pagePx: number): number {
  const unitPx = deltaMode === 1 ? WHEEL_LINE_PX : deltaMode === 2 ? pagePx : 1;
  return Math.exp(-deltaY * unitPx * (isPinch ? PINCH_GAIN : WHEEL_GAIN));
}

/** The distance between two times on the ruler at a zoom: the smallest round step whose labels do not touch. */
export function getTickStepDurationMs(pxPerMinute: number): number {
  const minutes =
    TICK_STEPS_MINUTES.find((step) => step * pxPerMinute >= TICK_MIN_DISTANCE_PX) ?? TICK_STEPS_MINUTES.at(-1)!;
  return minutes * MINUTE_DURATION_MS;
}

/** The minimap names at most this many times, however long the session is. */
const OVERVIEW_TICK_COUNT = 8;
/** The distances between two times on the minimap, in minutes. */
const OVERVIEW_TICK_STEPS_MINUTES = [15, 30, 60, 120, 240, 480, 1440] as const;

/**
 * The distance between two times on the minimap, which always shows the whole axis: the smallest round step that
 * names no more than a handful of times.
 */
export function getOverviewTickStepDurationMs(axisRange: AxisRange): number {
  const durationMinutes = getAxisDurationMs(axisRange) / MINUTE_DURATION_MS;
  const minutes =
    OVERVIEW_TICK_STEPS_MINUTES.find((step) => durationMinutes / step <= OVERVIEW_TICK_COUNT) ??
    OVERVIEW_TICK_STEPS_MINUTES.at(-1)!;
  return minutes * MINUTE_DURATION_MS;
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
export const toHourMinutePlainTimeString = (plainDateTimeMs: number) =>
  toPlainTimeString(plainDateTimeMs, { smallestUnit: "minute" });

/**
 * Where a time of day (typed at the playhead, without a date) first occurs on the axis: the time on the axis's first
 * day, or on a later day when the axis only reaches it there, as on an axis that runs past midnight.
 *
 * @param plainTimeString “hh:mm” or “hh:mm:ss”.
 * @returns The moment as `plainDateTimeMs`; `null` when the text is no time or the axis never reaches it.
 */
export function findFirstOccurrenceInAxisRange(axisRange: AxisRange, plainTimeString: string): number | null {
  let plainTime: Temporal.PlainTime;
  try {
    plainTime = Temporal.PlainTime.from(plainTimeString);
  } catch {
    return null; // “soon”, “25:00”
  }
  const firstPlainDate = toPlainDateTime(axisRange.startPlainDateTimeMs).toPlainDate();
  for (
    let plainDateTimeMs = toPlainDateTimeMs(firstPlainDate.toPlainDateTime(plainTime));
    plainDateTimeMs <= axisRange.endPlainDateTimeMs;
    plainDateTimeMs = addDays(plainDateTimeMs, 1)
  ) {
    if (plainDateTimeMs >= axisRange.startPlainDateTimeMs) return plainDateTimeMs;
  }
  return null;
}
