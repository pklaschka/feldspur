import { useState, type PointerEvent } from "react";
import {
  getLoudPlaceOffsetMsNear,
  getPlaceOffsetMsAtStripFraction,
  getStripFraction,
  type AnchorPlaceFrame,
  type AnchorPlaceRange,
} from "./anchorPlace.ts";
import type { AnchorPlaceStripProps } from "./AnchorPlaceStrip.tsx";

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
  /** The pointer went further than a hand trembles. */
  hasMoved: boolean;
}

/** This close beside the frame, a press still takes hold of it. */
const FRAME_GRAB_MARGIN_PX = 4;

/** A press that moves no further than this is a click. */
const CLICK_TOLERANCE_PX = 3;

/** Within this distance of the place, a click on the frame means the mark itself and chooses nothing. */
const MARK_RADIUS_PX = 11;

/**
 * Pointing at the strip. A press beside the frame chooses the loud spot nearest to it (`getLoudPlaceOffsetMsNear`), a
 * press on the frame takes hold of it without a jump; dragging on moves the place with the pointer. A click on the
 * frame beside its mark chooses as well, or a frame as wide as the strip would leave nothing to click.
 *
 * @returns The handlers for the strip.
 */
export function useStripPointerHandlers(props: AnchorPlaceStripProps, stripView: StripView) {
  const { stripRange, anchorPlaceOffsetMs, placeFrame, stripWidthPx } = stripView;
  const [stripDrag, setStripDrag] = useState<StripDrag | null>(null);
  const pxDurationMs = (stripRange.endPlaceOffsetMs - stripRange.startPlaceOffsetMs) / stripWidthPx;
  const chooseLoudPlace = (pointerPx: number) => {
    const loudPlaceOffsetMs = getLoudPlaceOffsetMsNear(
      props.anchorRefinement,
      props.refinementOffsetMs,
      props.envelopes,
      {
        pointedPlaceOffsetMs: getPlaceOffsetMsAtStripFraction(stripRange, pointerPx / stripWidthPx),
        pxDurationMs,
      },
    );
    props.onChoosePlace(loudPlaceOffsetMs);
    return loudPlaceOffsetMs;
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
      setStripDrag({ startClientX: event.clientX, startPlaceOffsetMs, startedOnFrame, hasMoved: false });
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
      const isClickOnFrame = stripDrag !== null && stripDrag.startedOnFrame && !stripDrag.hasMoved;
      if (isClickOnFrame && Math.abs(pointerPx - placePx) > MARK_RADIUS_PX) chooseLoudPlace(pointerPx);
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
