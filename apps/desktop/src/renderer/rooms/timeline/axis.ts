/**
 * The arithmetic of zooming and scrolling the time axis: how far one can zoom and where a zoom leaves the visible
 * stretch. Which stretch of time the axis spans and where a moment lies on it is in `session` (`axisRange.ts`), which
 * the strip with the whole session shares. Pure functions without React or DOM. Moments are `PlainDateTimeMs` (date and
 * time at the session's place), lengths on screen are CSS pixels, and the zoom is counted in pixels per minute.
 */
import { addDays, MINUTE_DURATION_MS, toPlainDateTime, toPlainDateTimeMs } from "@feldspur/core/time";
import { getAxisDurationMs, type AxisRange } from "../../session/index.ts";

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

/** How wide the whole axis is at a zoom. */
export function getAxisWidthPx(axisRange: AxisRange, pxPerMinute: number) {
  return (getAxisDurationMs(axisRange) / MINUTE_DURATION_MS) * pxPerMinute;
}

/**
 * The zoom at which the whole axis just fits into the visible width; one cannot zoom out further.
 *
 * @param visibleWidthPx Width of the part of the tracks one sees, without their heads.
 */
export function getFitPxPerMinute(axisRange: AxisRange, visibleWidthPx: number) {
  return Math.max(MIN_PX_PER_MINUTE, visibleWidthPx / (getAxisDurationMs(axisRange) / MINUTE_DURATION_MS));
}

/** A zoom kept between “everything fits” and the closest one. */
export function clampPxPerMinute(pxPerMinute: number, fitPxPerMinute: number) {
  return Math.min(Math.max(pxPerMinute, fitPxPerMinute), Math.max(MAX_PX_PER_MINUTE, fitPxPerMinute));
}

/**
 * How far the tracks must be scrolled so that a moment stands at a place on screen, for instance under the pointer
 * while zooming.
 *
 * @param axisFraction Where the moment lies on the axis (`getAxisFraction`).
 * @param atPx Where it shall stand, counted from the left edge of the visible part of the tracks.
 * @returns The scroll position in pixels, never negative; the browser caps it at the far end by itself.
 */
export function getScrollLeftPx(axisFraction: number, atPx: number, axisWidthPx: number) {
  return Math.max(0, axisFraction * axisWidthPx - atPx);
}

/**
 * The zoom as a position of the slider: 0 where everything fits, 1 at the closest zoom. Each step of the slider zooms
 * by the same factor, so it feels even at both ends.
 */
export function toSliderFraction(pxPerMinute: number, fitPxPerMinute: number): number {
  const logZoomRatio = Math.log(Math.max(MAX_PX_PER_MINUTE, fitPxPerMinute) / fitPxPerMinute);
  return logZoomRatio === 0 ? 0 : Math.log(pxPerMinute / fitPxPerMinute) / logZoomRatio;
}

/** The zoom at a position of the slider; the reverse of `toSliderFraction`. */
export function getPxPerMinuteAtSliderFraction(sliderFraction: number, fitPxPerMinute: number) {
  return fitPxPerMinute * Math.pow(Math.max(MAX_PX_PER_MINUTE, fitPxPerMinute) / fitPxPerMinute, sliderFraction);
}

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
