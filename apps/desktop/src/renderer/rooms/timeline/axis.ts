/**
 * The arithmetic of the time axis: which stretch of time it spans, where a moment lies on it, how far one can zoom and
 * where a zoom leaves the visible stretch. Pure functions without React or DOM. Moments are `PlainDateTimeMs` (date and
 * time at the session's place), lengths on screen are CSS pixels, and the zoom is counted in pixels per minute.
 */
import { toMilliseconds, toPlainTimeString } from "@feldspur/core/time";
import type { SessionView } from "../../../shared/api.ts";

const MINUTE_MS = toMilliseconds({ minutes: 1 });
/** Room before the first and after the last file, so nothing sticks to the edge. */
const RANGE_MARGIN_MS = toMilliseconds({ minutes: 2 });
/** The axis starts and ends on a multiple of this, so the ruler begins with a round time. */
const RANGE_STEP_MS = toMilliseconds({ minutes: 5 });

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
export function getContentSpan(view: Pick<SessionView, "rows" | "diary">): AxisRange | null {
  let startPlainDateTimeMs = Infinity;
  let endPlainDateTimeMs = -Infinity;
  const includeStretch = (fromPlainDateTimeMs: number, toPlainDateTimeMs: number) => {
    startPlainDateTimeMs = Math.min(startPlainDateTimeMs, fromPlainDateTimeMs);
    endPlainDateTimeMs = Math.max(endPlainDateTimeMs, toPlainDateTimeMs);
  };
  for (const row of view.rows) {
    if (row.startPlainDateTimeMs !== null) {
      includeStretch(row.startPlainDateTimeMs, row.endPlainDateTimeMs ?? row.startPlainDateTimeMs);
    }
  }
  for (const entry of view.diary) {
    if (entry.window) includeStretch(entry.window.fromPlainDateTimeMs, entry.window.toPlainDateTimeMs);
  }
  return Number.isFinite(startPlainDateTimeMs) ? { startPlainDateTimeMs, endPlainDateTimeMs } : null;
}

/**
 * The stretch of time the axis spans: the session's content (`getContentSpan`) with a little room on both sides,
 * rounded outwards to five minutes.
 *
 * @returns `null` while nothing in the session has a position.
 */
export function getAxisRange(view: Pick<SessionView, "rows" | "diary">): AxisRange | null {
  const contentSpan = getContentSpan(view);
  if (!contentSpan) return null;
  return {
    startPlainDateTimeMs:
      Math.floor((contentSpan.startPlainDateTimeMs - RANGE_MARGIN_MS) / RANGE_STEP_MS) * RANGE_STEP_MS,
    endPlainDateTimeMs: Math.ceil((contentSpan.endPlainDateTimeMs + RANGE_MARGIN_MS) / RANGE_STEP_MS) * RANGE_STEP_MS,
  };
}

/** How long the axis is. */
const getAxisDurationMs = (range: AxisRange) => range.endPlainDateTimeMs - range.startPlainDateTimeMs;

/**
 * Where a moment lies on the axis, as a share of its length: 0 at its start, 1 at its end. Moments outside give
 * shares outside 0 … 1.
 */
export const getShare = (range: AxisRange, plainDateTimeMs: number) =>
  (plainDateTimeMs - range.startPlainDateTimeMs) / getAxisDurationMs(range);

/** The moment at a share of the axis; the reverse of `getShare`. */
export const getPlainDateTimeMsAtShare = (range: AxisRange, share: number) =>
  range.startPlainDateTimeMs + share * getAxisDurationMs(range);

/** A share of the axis as the stylesheet takes it: “12.5%”. */
export const toPercent = (share: number) => `${Number((share * 100).toFixed(4))}%`;

/** How wide the whole axis is at a zoom. */
export const getAxisWidthPx = (range: AxisRange, pxPerMinute: number) =>
  (getAxisDurationMs(range) / MINUTE_MS) * pxPerMinute;

/**
 * The zoom at which the whole axis just fits into the visible width; one cannot zoom out further.
 *
 * @param visibleWidthPx Width of the part of the tracks one sees, without their heads.
 */
export const getFitPxPerMinute = (range: AxisRange, visibleWidthPx: number) =>
  Math.max(MIN_PX_PER_MINUTE, visibleWidthPx / (getAxisDurationMs(range) / MINUTE_MS));

/** A zoom kept between “everything fits” and the closest one. */
export const clampPxPerMinute = (pxPerMinute: number, fitPxPerMinute: number) =>
  Math.min(Math.max(pxPerMinute, fitPxPerMinute), Math.max(MAX_PX_PER_MINUTE, fitPxPerMinute));

/**
 * How far the tracks must be scrolled so that a moment stands at a place on screen, for instance under the pointer
 * while zooming.
 *
 * @param share Where the moment lies on the axis (`getShare`).
 * @param atPx Where it shall stand, counted from the left edge of the visible part of the tracks.
 * @returns The scroll position in pixels, never negative; the browser caps it at the far end by itself.
 */
export const getScrollLeftPx = (share: number, atPx: number, axisWidthPx: number) =>
  Math.max(0, share * axisWidthPx - atPx);

/**
 * The zoom as a position of the slider: 0 where everything fits, 1 at the closest zoom. Each step of the slider zooms
 * by the same factor, so it feels even at both ends.
 */
export function toSliderShare(pxPerMinute: number, fitPxPerMinute: number): number {
  const logZoomRatio = Math.log(Math.max(MAX_PX_PER_MINUTE, fitPxPerMinute) / fitPxPerMinute);
  return logZoomRatio === 0 ? 0 : Math.log(pxPerMinute / fitPxPerMinute) / logZoomRatio;
}

/** The zoom at a position of the slider; the reverse of `toSliderShare`. */
export const getPxPerMinuteAtSliderShare = (sliderShare: number, fitPxPerMinute: number) =>
  fitPxPerMinute * Math.pow(Math.max(MAX_PX_PER_MINUTE, fitPxPerMinute) / fitPxPerMinute, sliderShare);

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
  return minutes * MINUTE_MS;
}

/** The day strip names at most this many times, however long the session is. */
const OVERVIEW_TICK_COUNT = 8;
/** The distances between two times on the day strip, in minutes. */
const OVERVIEW_TICK_STEPS_MINUTES = [15, 30, 60, 120, 240, 480, 1440] as const;

/**
 * The distance between two times on the day strip, which always shows the whole axis: the smallest round step that
 * names no more than a handful of times.
 */
export function getOverviewTickStepDurationMs(range: AxisRange): number {
  const durationMinutes = getAxisDurationMs(range) / MINUTE_MS;
  const minutes =
    OVERVIEW_TICK_STEPS_MINUTES.find((step) => durationMinutes / step <= OVERVIEW_TICK_COUNT) ??
    OVERVIEW_TICK_STEPS_MINUTES.at(-1)!;
  return minutes * MINUTE_MS;
}

/** The times the ruler names, as `PlainDateTimeMs`: every multiple of the step inside the axis. */
export function getTickPlainDateTimeMsList(range: AxisRange, tickStepDurationMs: number): number[] {
  const tickPlainDateTimeMsList: number[] = [];
  const firstTickPlainDateTimeMs = Math.ceil(range.startPlainDateTimeMs / tickStepDurationMs) * tickStepDurationMs;
  for (
    let tickPlainDateTimeMs = firstTickPlainDateTimeMs;
    tickPlainDateTimeMs < range.endPlainDateTimeMs;
    tickPlainDateTimeMs += tickStepDurationMs
  ) {
    tickPlainDateTimeMsList.push(tickPlainDateTimeMs);
  }
  return tickPlainDateTimeMsList;
}

/** Hours and minutes of a moment, as the ruler and the day strip write it: “10:00”. */
export const toHourMinutePlainTimeString = (plainDateTimeMs: number) => toPlainTimeString(plainDateTimeMs).slice(0, 5);

const DAY_MS = 24 * 60 * MINUTE_MS;

/**
 * The moment on the axis at which a clock shows a time of day. An axis that runs past midnight has the time on its
 * second day where the first does not reach it.
 *
 * @param plainTimeString “hh:mm” or “hh:mm:ss”.
 * @returns `null` when the text is no time or the axis never reaches it.
 */
export function findPlainDateTimeMsAtPlainTime(range: AxisRange, plainTimeString: string): number | null {
  const match = /^(\d{1,2}):(\d{2})(?::(\d{2}))?$/.exec(plainTimeString);
  if (!match) return null;
  const [hours, minutes, seconds] = [match[1], match[2], match[3] ?? "0"].map(Number);
  const fromDayStartMs = ((hours! * 60 + minutes!) * 60 + seconds!) * 1000;
  const firstDayStartPlainDateTimeMs = Math.floor(range.startPlainDateTimeMs / DAY_MS) * DAY_MS;
  for (
    let plainDateTimeMs = firstDayStartPlainDateTimeMs + fromDayStartMs;
    plainDateTimeMs <= range.endPlainDateTimeMs;
    plainDateTimeMs += DAY_MS
  ) {
    if (plainDateTimeMs >= range.startPlainDateTimeMs) return plainDateTimeMs;
  }
  return null;
}
