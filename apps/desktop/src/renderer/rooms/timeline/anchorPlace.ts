/**
 * The place at which an anchor ties its two recordings (“Stelle”), as fine alignment lets one choose another: how far
 * it can go, what the strip above the waveforms shows, and where a click on the strip lands. Changing the place moves
 * the points in both recordings alike, so the recordings lie to each other as before.
 *
 * A place is counted as `anchorPlaceOffsetMs`: how far it lies after the place the anchor ties now, in whole ms, the
 * same in both recordings.
 */
import { SECOND_DURATION_MS, toMilliseconds } from "@feldspur/core/time";
import type { AnchorRefinement } from "./anchorRefinement.ts";
import type { AnchorPoint } from "./anchorPoints.ts";
import { getLoudnessValueAt, type Envelope } from "../../session/index.ts";
import type { MediaRange } from "./waveformTiles.ts";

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

/** To each side of what both recordings share, the strip shows this fraction of it: there it says one is not running. */
const STRIP_MARGIN_FRACTION = 0.025;

/** The frame is at least this wide, so it can be seen and grabbed on a strip that stands for hours. */
const SMALLEST_FRAME_WIDTH_PX = 16;

/** A click looks for a loud spot this far to each side of the pointer: as far as half the smallest frame reaches. */
const LOUD_SPOT_SEARCH_WIDTH_PX = 8;

/** On the strip of a long recording a few pixels are minutes: the search never goes further than this to each side. */
const LONGEST_LOUD_SPOT_SEARCH_DURATION_MS = toMilliseconds({ seconds: 30 });

/** A spot counts as loud when both recordings together rise this many envelope steps above the quietest (8 dB). */
const SMALLEST_LOUDNESS_RISE = 20;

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

/**
 * Where a click on the strip lands: a pixel can stand for many seconds, so the loudest spot of both recordings within a
 * few pixels of the pointer is taken, the nearest one if several are as loud. Where nothing stands out, where no
 * envelope is there, and on a strip so short that one can aim closer than the envelope tells spots apart, the pointed
 * place itself.
 *
 * @param pointedPlaceOffsetMs The place under the pointer.
 * @param pxDurationMs How much time a pixel of the strip stands for.
 */
export function getLoudPlaceOffsetMsNear(
  { referencePoint, deviceClockPoint }: Pick<AnchorRefinement, "referencePoint" | "deviceClockPoint">,
  refinementOffsetMs: number,
  envelopes: AnchorPlaceEnvelopes,
  { pointedPlaceOffsetMs, pxDurationMs }: { pointedPlaceOffsetMs: number; pxDurationMs: number },
): number {
  const anchorPlaceLimits = findAnchorPlaceLimits({ referencePoint, deviceClockPoint }, refinementOffsetMs);
  const steppedEnvelope = envelopes.reference ?? envelopes.deviceClock;
  if (!anchorPlaceLimits || !steppedEnvelope) return pointedPlaceOffsetMs;
  const searchDurationMs = Math.min(LONGEST_LOUD_SPOT_SEARCH_DURATION_MS, LOUD_SPOT_SEARCH_WIDTH_PX * pxDurationMs);
  const valueDurationMs = SECOND_DURATION_MS / steppedEnvelope.rate;
  const isAimedCloserThanValues = searchDurationMs < valueDurationMs;
  if (isAimedCloserThanValues) return pointedPlaceOffsetMs;

  const deviceClockMediaMs = deviceClockPoint.atMediaMs + refinementOffsetMs;
  const steppedMediaMs = envelopes.reference ? referencePoint.atMediaMs : deviceClockMediaMs;
  const getLoudness = (placeOffsetMs: number) =>
    getLoudnessValueAt(envelopes.reference, referencePoint.atMediaMs + placeOffsetMs) +
    getLoudnessValueAt(envelopes.deviceClock, deviceClockMediaMs + placeOffsetMs);
  // The middles of the envelope's values within reach: which moment of its stretch was loud, a value does not say.
  const firstValueIndex = Math.ceil((steppedMediaMs + pointedPlaceOffsetMs - searchDurationMs) / valueDurationMs - 0.5);
  const lastValueIndex = Math.floor((steppedMediaMs + pointedPlaceOffsetMs + searchDurationMs) / valueDurationMs - 0.5);
  const spots = Array.from({ length: Math.max(0, lastValueIndex - firstValueIndex + 1) }, (_, spotIndex) =>
    Math.round((firstValueIndex + spotIndex + 0.5) * valueDurationMs - steppedMediaMs),
  )
    .filter(
      (placeOffsetMs) =>
        placeOffsetMs >= anchorPlaceLimits.startPlaceOffsetMs && placeOffsetMs <= anchorPlaceLimits.endPlaceOffsetMs,
    )
    .map((placeOffsetMs) => ({
      placeOffsetMs,
      loudness: getLoudness(placeOffsetMs),
      distanceMs: Math.abs(placeOffsetMs - pointedPlaceOffsetMs),
    }))
    .toSorted((a, b) => b.loudness - a.loudness || a.distanceMs - b.distanceMs);
  const [loudestSpot, quietestSpot] = [spots[0], spots.at(-1)];
  if (!loudestSpot || !quietestSpot) return pointedPlaceOffsetMs;
  const standsOut = loudestSpot.loudness - quietestSpot.loudness >= SMALLEST_LOUDNESS_RISE;
  return standsOut ? loudestSpot.placeOffsetMs : pointedPlaceOffsetMs;
}

/** How much time a stretch of places covers. */
function getRangeDurationMs({ startPlaceOffsetMs, endPlaceOffsetMs }: AnchorPlaceRange): number {
  return endPlaceOffsetMs - startPlaceOffsetMs;
}
