/**
 * The arithmetic of zooming and scrolling the time axis: how far one can zoom and where a zoom leaves the visible
 * stretch. Which stretch of time the axis spans and where a moment lies on it is in `session` (`axisRange.ts`), which
 * the strip with the whole session shares. Pure functions without React or DOM. Moments are `PlainDateTimeMs` (date and
 * time at the session's place), lengths on screen are CSS pixels, and the zoom is counted in pixels per minute.
 */
import { addDays, MINUTE_DURATION_MS, toPlainDateTime, toPlainDateTimeMs } from "@feldspur/core/time";
import { getAxisDurationMs, type AxisRange } from "../../session/index.ts";

/** The farthest and the closest zoom of an axis, in pixels per minute. */
export interface ZoomRange {
  /** Farthest: the whole axis fits into the visible width. */
  fitPxPerMinute: number;
  closestPxPerMinute: number;
}

/** The blocks of times the ruler draws, counted from the epoch of `PlainDateTimeMs`. */
export interface TickBlocks {
  firstBlockIndex: number;
  lastBlockIndex: number;
}

/** Closest zoom: this many pixels for a minute, unless the axis would get too wide (`MAX_AXIS_WIDTH_PX`). */
export const MAX_PX_PER_MINUTE = 240;
/**
 * The axis gets at most this wide. Chromium lays out nothing beyond 33.5 million pixels (2^31 / 64), and what lies
 * further right piles up there; an axis over months or years reaches that long before the closest zoom.
 */
export const MAX_AXIS_WIDTH_PX = 30_000_000;
/** Farthest zoom there is, even for a session of several days. */
const MIN_PX_PER_MINUTE = 0.2;
/** Two times on the ruler stand at least this far apart, so their labels never touch. */
const TICK_MIN_DISTANCE_PX = 64;
/** The distances between two times on the ruler, in minutes, from close to far. */
const TICK_STEPS_MINUTES = [1, 2, 5, 10, 15, 30, 60, 120, 240] as const;

/** So many times of the ruler are drawn together (`getDrawnTickBlocks`): at least the width of a usual window. */
const TICKS_PER_BLOCK = 20;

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

/**
 * The farthest and the closest zoom of an axis: from “everything fits” to `MAX_PX_PER_MINUTE`, or to the zoom at which
 * a very long axis reaches `MAX_AXIS_WIDTH_PX`.
 */
export function getZoomRange(axisRange: AxisRange, visibleWidthPx: number): ZoomRange {
  const fitPxPerMinute = getFitPxPerMinute(axisRange, visibleWidthPx);
  const widestPxPerMinute = MAX_AXIS_WIDTH_PX / (getAxisDurationMs(axisRange) / MINUTE_DURATION_MS);
  return {
    fitPxPerMinute,
    closestPxPerMinute: Math.max(fitPxPerMinute, Math.min(MAX_PX_PER_MINUTE, widestPxPerMinute)),
  };
}

/** A zoom kept between the farthest and the closest one. */
export function clampPxPerMinute(pxPerMinute: number, zoomRange: ZoomRange) {
  return Math.min(Math.max(pxPerMinute, zoomRange.fitPxPerMinute), zoomRange.closestPxPerMinute);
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
export function toSliderFraction(pxPerMinute: number, { fitPxPerMinute, closestPxPerMinute }: ZoomRange): number {
  const logZoomRatio = Math.log(closestPxPerMinute / fitPxPerMinute);
  return logZoomRatio === 0 ? 0 : Math.log(pxPerMinute / fitPxPerMinute) / logZoomRatio;
}

/** The zoom at a position of the slider; the reverse of `toSliderFraction`. */
export function getPxPerMinuteAtSliderFraction(
  sliderFraction: number,
  { fitPxPerMinute, closestPxPerMinute }: ZoomRange,
) {
  return fitPxPerMinute * Math.pow(closestPxPerMinute / fitPxPerMinute, sliderFraction);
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
 * Which times the ruler draws: those in sight and some on both sides, however long the axis is. An axis over years has
 * hundreds of thousands of times, and drawing them all made every step of the zoom take up to seconds. Cut into blocks
 * of time, so that scrolling draws anew only when it reaches the next block.
 *
 * @param visibleRange From when to when the axis is in sight.
 * @returns The first and last block drawn; `getTickBlockRange` says from when to when they reach.
 */
export function getDrawnTickBlocks(visibleRange: AxisRange, tickStepDurationMs: number): TickBlocks {
  const blockDurationMs = tickStepDurationMs * TICKS_PER_BLOCK;
  return {
    firstBlockIndex: Math.floor(visibleRange.startPlainDateTimeMs / blockDurationMs) - 1,
    lastBlockIndex: Math.floor(visibleRange.endPlainDateTimeMs / blockDurationMs) + 1,
  };
}

/** The part of the axis the blocks of times cover. */
export function getTickBlockRange(
  axisRange: AxisRange,
  { firstBlockIndex, lastBlockIndex }: TickBlocks,
  tickStepDurationMs: number,
): AxisRange {
  const blockDurationMs = tickStepDurationMs * TICKS_PER_BLOCK;
  return {
    startPlainDateTimeMs: Math.max(axisRange.startPlainDateTimeMs, firstBlockIndex * blockDurationMs),
    endPlainDateTimeMs: Math.min(axisRange.endPlainDateTimeMs, (lastBlockIndex + 1) * blockDurationMs),
  };
}

/**
 * Where a time of day (typed at the playhead, without a date) lies on the axis: on the day the playhead stands on, or,
 * where the axis does not reach the time on that day, the first time it does. So an axis over several days stays on
 * the day one looks at, and one that runs past midnight finds “01:00” from the evening before.
 *
 * @param plainTimeString “hh:mm” or “hh:mm:ss”.
 * @param playheadPlainDateTimeMs Where the playhead stands; `null` for nowhere.
 * @returns The moment as `plainDateTimeMs`; `null` when the text is no time or the axis never reaches it.
 */
export function findPlainTimeInAxisRange(
  axisRange: AxisRange,
  plainTimeString: string,
  playheadPlainDateTimeMs: number | null,
): number | null {
  let plainTime: Temporal.PlainTime;
  try {
    plainTime = Temporal.PlainTime.from(plainTimeString);
  } catch {
    return null; // “soon”, “25:00”
  }
  const getOnDayOf = (plainDateTimeMs: number) =>
    toPlainDateTimeMs(toPlainDateTime(plainDateTimeMs).toPlainDate().toPlainDateTime(plainTime));
  const isOnAxis = (plainDateTimeMs: number) =>
    plainDateTimeMs >= axisRange.startPlainDateTimeMs && plainDateTimeMs <= axisRange.endPlainDateTimeMs;
  const onFirstDayPlainDateTimeMs = getOnDayOf(axisRange.startPlainDateTimeMs);
  const candidates = [
    ...(playheadPlainDateTimeMs === null ? [] : [getOnDayOf(playheadPlainDateTimeMs)]),
    onFirstDayPlainDateTimeMs,
    // The first day may begin after this time; every time of day comes round within the next one.
    addDays(onFirstDayPlainDateTimeMs, 1),
  ];
  return candidates.find(isOnAxis) ?? null;
}
