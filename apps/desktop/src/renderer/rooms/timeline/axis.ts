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

/** A part of the axis, as fractions of it. */
export interface AxisPart {
  startAxisFraction: number;
  lengthAxisFraction: number;
}

/** Closest zoom: this many pixels for a minute, however long the axis is. */
export const MAX_PX_PER_MINUTE = 240;

/** The whole axis, as a part of itself. */
export const WHOLE_AXIS_PART: AxisPart = { startAxisFraction: 0, lengthAxisFraction: 1 };

/**
 * The track lanes are laid out at most this wide. Chromium lays out nothing beyond 33.5 million pixels of the screen
 * (2^31 / 64), on a screen with two of them to the CSS pixel half as many CSS pixels: what lies further right piles up
 * there, and the ruler, the lines and the headers go missing. This leaves room for what lies outside the part (up to
 * five times its width, `styles/functions.css`) on a screen with three. Almost six days reach the width at the closest
 * zoom; a longer axis is then laid out in part (`getLaidOutPart`).
 */
export const MAX_LAID_OUT_WIDTH_PX = 2_000_000;
/** A part laid out anew is this wide: far enough to scroll and zoom for a while before the next one. */
const NEW_LAID_OUT_WIDTH_PX = 1_000_000;
/** The next part is laid out before what is in sight comes this close to the end of the present one. */
const LAID_OUT_MARGIN_PX = 20_000;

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
  // Not measured yet, the width is 0; as a pixel, the zoom stays a number one can take the logarithm of.
  return Math.max(1, visibleWidthPx) / (getAxisDurationMs(axisRange) / MINUTE_DURATION_MS);
}

/** The farthest and the closest zoom of an axis: from “everything fits” to `MAX_PX_PER_MINUTE`. */
export function getZoomRange(axisRange: AxisRange, visibleWidthPx: number): ZoomRange {
  const fitPxPerMinute = getFitPxPerMinute(axisRange, visibleWidthPx);
  return { fitPxPerMinute, closestPxPerMinute: Math.max(fitPxPerMinute, MAX_PX_PER_MINUTE) };
}

/** A zoom kept between the farthest and the closest one. */
export function clampPxPerMinute(pxPerMinute: number, zoomRange: ZoomRange) {
  return Math.min(Math.max(pxPerMinute, zoomRange.fitPxPerMinute), zoomRange.closestPxPerMinute);
}

/**
 * Where the visible part starts so that a moment stands at a place on screen, for instance under the pointer while
 * zooming. It never reaches past either end of the axis.
 *
 * @param axisFraction Where the moment lies on the axis (`getAxisFraction`).
 * @param atPx Where it shall stand, counted from the left edge of the visible part of the tracks.
 */
export function getViewportStartAxisFraction(
  axisFraction: number,
  atPx: number,
  axisWidthPx: number,
  visibleWidthPx: number,
) {
  if (axisWidthPx === 0) return 0;
  const lastStartAxisFraction = Math.max(0, 1 - visibleWidthPx / axisWidthPx);
  return Math.min(lastStartAxisFraction, Math.max(0, axisFraction - atPx / axisWidthPx));
}

/**
 * Which part of the axis the track lanes lay out: the whole axis as long as it is no wider than
 * `MAX_LAID_OUT_WIDTH_PX`, else a stretch of it around what is in sight. The present part stays while it fits the zoom
 * and reaches far enough past both sides, so that scrolling and zooming seldom lay out another.
 *
 * @param visiblePart What of the axis is in sight.
 */
export function getLaidOutPart(presentPart: AxisPart, visiblePart: AxisPart, axisWidthPx: number): AxisPart {
  if (axisWidthPx <= MAX_LAID_OUT_WIDTH_PX) return WHOLE_AXIS_PART;
  const marginAxisFraction = LAID_OUT_MARGIN_PX / axisWidthPx;
  const visibleEndAxisFraction = getPartEndAxisFraction(visiblePart);
  const reachesFarEnough =
    presentPart.startAxisFraction <= Math.max(0, visiblePart.startAxisFraction - marginAxisFraction) &&
    getPartEndAxisFraction(presentPart) >= Math.min(1, visibleEndAxisFraction + marginAxisFraction);
  if (reachesFarEnough && presentPart.lengthAxisFraction * axisWidthPx <= MAX_LAID_OUT_WIDTH_PX) return presentPart;
  const lengthAxisFraction = NEW_LAID_OUT_WIDTH_PX / axisWidthPx;
  const visibleMiddleAxisFraction = visiblePart.startAxisFraction + visiblePart.lengthAxisFraction / 2;
  const startAxisFraction = Math.min(
    1 - lengthAxisFraction,
    Math.max(0, visibleMiddleAxisFraction - lengthAxisFraction / 2),
  );
  return { startAxisFraction, lengthAxisFraction };
}

/** How far the laid out part must be scrolled so that a fraction of the axis stands at the left edge. */
export function getScrollLeftPx(axisFraction: number, laidOutPart: AxisPart, axisWidthPx: number) {
  return (axisFraction - laidOutPart.startAxisFraction) * axisWidthPx;
}

/** The fraction of the axis at the left edge of the scrolled part; the reverse of `getScrollLeftPx`. */
export function getAxisFractionAtScrollLeft(scrollLeftPx: number, laidOutPart: AxisPart, axisWidthPx: number) {
  return laidOutPart.startAxisFraction + (axisWidthPx === 0 ? 0 : scrollLeftPx / axisWidthPx);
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

/** Where a part of the axis ends. */
function getPartEndAxisFraction({ startAxisFraction, lengthAxisFraction }: AxisPart) {
  // Kept to 1: a part that reaches the end of the axis must not miss it by a rounding error.
  const endAxisFraction = startAxisFraction + lengthAxisFraction;
  return Math.abs(endAxisFraction - 1) < Number.EPSILON * 2 ? 1 : endAxisFraction;
}
