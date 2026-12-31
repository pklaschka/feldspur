/**
 * The place at which an anchor ties its two recordings (“Stelle”), as fine alignment lets one choose another: how far
 * it can go and what the strip above the waveforms shows. Where a click on the strip lands says `loudSpot.ts`. Changing
 * the place moves the points in both recordings alike, so the recordings lie to each other as before.
 *
 * A place is counted as `anchorPlaceOffsetMs`: how far it lies after the place the anchor ties now, in whole ms, the
 * same in both recordings.
 */
import type { AnchorRefinement } from "./anchorRefinement.ts";
import type { AnchorPoint } from "../anchors/anchorPoints.ts";
import type { Envelope } from "../../../session/index.ts";
import type { MediaRange } from "./waveforms/waveformTiles.ts";

/** A stretch of places: from the first to the last, counted as `anchorPlaceOffsetMs`. */
export interface AnchorPlaceRange {
  startPlaceOffsetMs: number;
  endPlaceOffsetMs: number;
}

/** The envelopes of the two recordings; `null` for one whose sound was not analysed or has not come yet. */
export interface AnchorPlaceEnvelopes {
  reference: Envelope | null;
  deviceClock: Envelope | null;
}

/** The frame on the strip that marks the visible stretch, in pixels from the left edge of the strip. */
export interface AnchorPlaceFrame {
  leftPx: number;
  widthPx: number;
}

/**
 * To each side of what both recordings share, the strip shows this fraction of it: there it says one is not running.
 */
const STRIP_MARGIN_FRACTION = 0.025;

/** The frame is at least this wide, so it can be seen and grabbed on a strip that stands for hours. */
export const SMALLEST_FRAME_WIDTH_PX = 16;

/**
 * The places the anchor can have: where both recordings run, as they lie to each other now.
 *
 * @param refinementOffsetMs How far the outline is moved.
 * @returns `null` when the two share no stretch, or when it has no known end because neither length is known.
 */
export function findAnchorPlaceLimits(
  { referencePoint, deviceClockPoint }: Pick<AnchorRefinement, "referencePoint" | "deviceClockPoint">,
  refinementOffsetMs: number,
): AnchorPlaceRange | null {
  const deviceClockMediaMs = deviceClockPoint.atMediaMs + refinementOffsetMs;
  // Whole ms inside the overlap: the outline may lie at a fraction of one.
  const startPlaceOffsetMs = Math.ceil(Math.max(-referencePoint.atMediaMs, -deviceClockMediaMs));
  const endPlaceOffsetMs = Math.floor(
    Math.min(
      (referencePoint.source.durationMs ?? Infinity) - referencePoint.atMediaMs,
      (deviceClockPoint.source.durationMs ?? Infinity) - deviceClockMediaMs,
    ),
  );
  return Number.isFinite(endPlaceOffsetMs) && startPlaceOffsetMs < endPlaceOffsetMs
    ? { startPlaceOffsetMs, endPlaceOffsetMs }
    : null;
}

/** A place kept where both recordings run, in whole ms. */
export function clampAnchorPlaceOffsetMs(anchorPlaceLimits: AnchorPlaceRange, anchorPlaceOffsetMs: number): number {
  const { startPlaceOffsetMs, endPlaceOffsetMs } = anchorPlaceLimits;
  // `+ 0` makes a zero of the minus zero that rounding can leave.
  return Math.min(endPlaceOffsetMs, Math.max(startPlaceOffsetMs, Math.round(anchorPlaceOffsetMs))) + 0;
}

/**
 * What the strip shows from edge to edge: the stretch both recordings shared before the outline was moved and the one
 * they share now, with a little of what lies beside. Counting both keeps the strip still while the outline is dragged a
 * little, and keeps every place on it when it is dragged far.
 */
export function getAnchorPlaceStripRange(
  unmovedPlaceLimits: AnchorPlaceRange | null,
  anchorPlaceLimits: AnchorPlaceRange,
): AnchorPlaceRange {
  const startPlaceOffsetMs = Math.min(
    anchorPlaceLimits.startPlaceOffsetMs,
    unmovedPlaceLimits?.startPlaceOffsetMs ?? Infinity,
  );
  const endPlaceOffsetMs = Math.max(
    anchorPlaceLimits.endPlaceOffsetMs,
    unmovedPlaceLimits?.endPlaceOffsetMs ?? -Infinity,
  );
  const marginDurationMs = (endPlaceOffsetMs - startPlaceOffsetMs) * STRIP_MARGIN_FRACTION;
  return {
    startPlaceOffsetMs: startPlaceOffsetMs - marginDurationMs,
    endPlaceOffsetMs: endPlaceOffsetMs + marginDurationMs,
  };
}

/** Where a place lies on the strip: 0 at its left edge, 1 at its right edge. */
export function getStripFraction(stripRange: AnchorPlaceRange, anchorPlaceOffsetMs: number): number {
  return (anchorPlaceOffsetMs - stripRange.startPlaceOffsetMs) / getRangeDurationMs(stripRange);
}

/** The place at a fraction of the strip, the reverse of `getStripFraction`. */
export function getPlaceOffsetMsAtStripFraction(stripRange: AnchorPlaceRange, stripFraction: number): number {
  return stripRange.startPlaceOffsetMs + stripFraction * getRangeDurationMs(stripRange);
}

/** The frame around the visible stretch on the strip: never too narrow to see, and never beyond the strip. */
export function getAnchorPlaceFrame(
  stripRange: AnchorPlaceRange,
  anchorPlaceOffsetMs: number,
  visibleDurationMs: number,
  stripWidthPx: number,
): AnchorPlaceFrame {
  const placePx = getStripFraction(stripRange, anchorPlaceOffsetMs) * stripWidthPx;
  const visibleWidthPx = (visibleDurationMs / getRangeDurationMs(stripRange)) * stripWidthPx;
  const halfWidthPx = Math.max(SMALLEST_FRAME_WIDTH_PX, visibleWidthPx) / 2;
  const leftPx = Math.max(0, placePx - halfWidthPx);
  return { leftPx, widthPx: Math.min(stripWidthPx, placePx + halfWidthPx) - leftPx };
}

/** The part of a recording a stretch of places stands for. It may reach beyond the file. */
export function getMediaRangeOfPlaces(point: AnchorPoint, placeRange: AnchorPlaceRange): MediaRange {
  return {
    fromMediaMs: point.atMediaMs + placeRange.startPlaceOffsetMs,
    toMediaMs: point.atMediaMs + placeRange.endPlaceOffsetMs,
  };
}

/** How much time a stretch of places covers. */
function getRangeDurationMs({ startPlaceOffsetMs, endPlaceOffsetMs }: AnchorPlaceRange): number {
  return endPlaceOffsetMs - startPlaceOffsetMs;
}
