import { useState, type PointerEvent } from "react";
import {
  getPlaceOffsetMsAtStripFraction,
  getStripFraction,
  type AnchorPlaceFrame,
  type AnchorPlaceRange,
} from "../anchorPlace.ts";
import type { AnchorPlaceStripProps } from "./AnchorPlaceStrip.tsx";
import { findLoudSpotNear } from "../loudSpot.ts";

/** What the strip looks like at the moment, for reading a place off the pointer. */
export interface StripView {
  stripRange: AnchorPlaceRange;
  anchorPlaceOffsetMs: number;
  placeFrame: AnchorPlaceFrame;
  stripWidthPx: number;
}

/** A press on the strip that has not ended. */
interface StripDrag {
  startClientX: number;
  /** The place as the press began, or the one the press chose. */
  startPlaceOffsetMs: number;
  /** Pressed on the frame, which is taken hold of; elsewhere the press itself chose a place. */
  startedOnFrame: boolean;
  /** Pressed on the round mark above the strip: a click on it means the place it stands at. */
  startedOnMark: boolean;
  /** The pointer went further than a hand trembles. */
  hasMoved: boolean;
}

/** This close beside the frame, a press still takes hold of it. */
const FRAME_GRAB_MARGIN_PX = 4;

/** A press that moves no further than this is a click. */
const CLICK_TOLERANCE_PX = 3;

/** Within this distance of the line at the place, a click means the place itself and chooses nothing. */
const PLACE_LINE_RADIUS_PX = 2;

/** The attribute by which a press on the round mark is told from one on the strip below it. */
const PLACE_MARK_ATTRIBUTE = "data-place-mark";

/** Attributes for the round mark above the strip (`PLACE_MARK_ATTRIBUTE`). */
export const PLACE_MARK_PROPS = { [PLACE_MARK_ATTRIBUTE]: true } as const;

/**
 * Pointing at the strip. A press beside the frame chooses the loud spot nearest to it (`findLoudSpotNear`), a
 * press on the frame takes hold of it without a jump; dragging on moves the place with the pointer. A click on the
 * frame beside its line chooses as well: a loud spot just missed lies within the frame, and a frame as wide as the
 * strip would leave nothing to click.
 *
 * @returns The handlers for the strip.
 */
export function useStripPointerHandlers(props: AnchorPlaceStripProps, stripView: StripView) {
  const { stripRange, anchorPlaceOffsetMs, placeFrame, stripWidthPx } = stripView;
  const [stripDrag, setStripDrag] = useState<StripDrag | null>(null);
  const pxDurationMs = (stripRange.endPlaceOffsetMs - stripRange.startPlaceOffsetMs) / stripWidthPx;
  const chooseLoudPlace = (pointerPx: number) => {
    const pointedPlaceOffsetMs = getPlaceOffsetMsAtStripFraction(stripRange, pointerPx / stripWidthPx);
    const loudSpot = findLoudSpotNear(props.anchorRefinement, props.refinementOffsetMs, props.envelopes, {
      pointedPlaceOffsetMs,
      pxDurationMs,
    });
    if (loudSpot) props.onChooseLoudSpot(loudSpot);
    else props.onChoosePlace(pointedPlaceOffsetMs);
    return loudSpot?.placeOffsetMs ?? pointedPlaceOffsetMs;
  };
  const endDrag = () => setStripDrag(null);
  return {
    "data-dragging": stripDrag?.hasMoved || undefined,
    onPointerDown: (event: PointerEvent<HTMLDivElement>) => {
      // Only the main button: after a right click the context menu may swallow the release, and the drag would hang.
      if (event.button !== 0) return;
      event.currentTarget.setPointerCapture?.(event.pointerId);
      const pointerPx = getPointerPx(event);
      const startedOnFrame =
        pointerPx >= placeFrame.leftPx - FRAME_GRAB_MARGIN_PX &&
        pointerPx <= placeFrame.leftPx + placeFrame.widthPx + FRAME_GRAB_MARGIN_PX;
      const startPlaceOffsetMs = startedOnFrame ? anchorPlaceOffsetMs : chooseLoudPlace(pointerPx);
      const startedOnMark =
        event.target instanceof Element && event.target.closest(`[${PLACE_MARK_ATTRIBUTE}]`) !== null;
      setStripDrag({
        startClientX: event.clientX,
        startPlaceOffsetMs,
        startedOnFrame,
        startedOnMark,
        hasMoved: false,
      });
    },
    onPointerMove: (event: PointerEvent<HTMLDivElement>) => {
      if (!stripDrag) return;
      const movedPx = event.clientX - stripDrag.startClientX;
      if (!stripDrag.hasMoved && Math.abs(movedPx) <= CLICK_TOLERANCE_PX) return;
      if (!stripDrag.hasMoved) setStripDrag({ ...stripDrag, hasMoved: true });
      props.onChoosePlace(stripDrag.startPlaceOffsetMs + movedPx * pxDurationMs);
    },
    onPointerUp: (event: PointerEvent<HTMLDivElement>) => {
      const pointerPx = getPointerPx(event);
      const placePx = getStripFraction(stripRange, anchorPlaceOffsetMs) * stripWidthPx;
      const isClickOnFrame = stripDrag?.startedOnFrame && !stripDrag.startedOnMark && !stripDrag.hasMoved;
      if (isClickOnFrame && Math.abs(pointerPx - placePx) > PLACE_LINE_RADIUS_PX) chooseLoudPlace(pointerPx);
      endDrag();
    },
    onPointerCancel: endDrag,
    onLostPointerCapture: endDrag,
  };
}

/** Where the pointer is on the strip, in pixels from its left edge. */
function getPointerPx(event: PointerEvent<HTMLDivElement>): number {
  return event.clientX - event.currentTarget.getBoundingClientRect().left - event.currentTarget.clientLeft;
}
