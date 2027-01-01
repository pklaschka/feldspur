import { useEffect, useEffectEvent, useLayoutEffect, useRef, useState } from "react";

/** What `useScanPageZoom` gives the view of a scan page. */
export interface ScanPageZoom {
  /** 1 = the whole page fits (small scans are enlarged for that), above it zoomed in. */
  zoomFactor: number;
  /** Goes on the scrolling element around the page. */
  stageRef: React.RefObject<HTMLDivElement | null>;
  zoomIn: () => void;
  zoomOut: () => void;
  resetZoom: () => void;
  canZoomIn: boolean;
  canZoomOut: boolean;
}

/** A point in the visible part of the scrolling element, in CSS pixels from its top left corner. */
interface PointInStage {
  x: number;
  y: number;
}

/** The position of a spot that must stay in place while zooming: in the scrolled content and in the stage. */
interface AnchoredSpot {
  /** As a fraction of the width of the scrolled content. */
  contentFractionX: number;
  /** As a fraction of the height of the scrolled content. */
  contentFractionY: number;
  pointInStage: PointInStage;
}

/** The furthest one zooms into a scan page: six times the size at which the whole page fits. */
const MAX_ZOOM_FACTOR = 6;
/** One step of the keys and commands: a quarter larger or smaller. */
const ZOOM_STEP_FACTOR = 1.25;
/** How much one pixel of the wheel zooms, as the exponent of e; a line of a wheel that reports lines counts more. */
const WHEEL_ZOOM_PER_PIXEL = 0.004;
const WHEEL_ZOOM_PER_LINE = 0.05;
/** The zoom factor is rounded to this fraction (a hundred-thousandth), finer than any step of wheel or touchpad. */
const ZOOM_ROUNDING = 100_000;

/**
 * The zoom of a scan page, as in v0.5: Ctrl or ⌘ with the wheel zooms at the pointer (also pinching on a touchpad),
 * the wheel alone scrolls; steps for the commands. The spot under the pointer (or the middle) stays where it is: the
 * scroll position is adjusted after the page has its new layout. A component that should start at the whole page again
 * for another scan page gets a new `key`.
 */
export function useScanPageZoom(): ScanPageZoom {
  const stageRef = useRef<HTMLDivElement>(null);
  const [zoomFactor, setZoomFactor] = useState(1);
  // Where the spot that must stay in place was before the zoom.
  const anchoredSpotRef = useRef<AnchoredSpot | null>(null);
  // The zoom factor last asked for, which several wheel events between two renders (a touchpad pinches fast) build on;
  // the state alone would give each of them the same old factor and swallow all but the last.
  const requestedZoomFactorRef = useRef(1);
  const zoomTo = (nextZoomFactor: number, at?: PointInStage) => {
    const stage = stageRef.current;
    // Rounded only against float noise (steps in and out land on 1 again): a touchpad pinches in steps of a few
    // thousandths, which rounding to hundredths swallowed, so the page never zoomed.
    const clampedZoomFactor = Math.min(
      MAX_ZOOM_FACTOR,
      Math.max(1, Math.round(nextZoomFactor * ZOOM_ROUNDING) / ZOOM_ROUNDING),
    );
    if (clampedZoomFactor === requestedZoomFactorRef.current) return;
    requestedZoomFactorRef.current = clampedZoomFactor;
    // A spot already waiting for the layout stays: it was measured before the first of these zooms.
    if (stage && !anchoredSpotRef.current) {
      const pointInStage = at ?? { x: stage.clientWidth / 2, y: stage.clientHeight / 2 };
      anchoredSpotRef.current = {
        contentFractionX: (stage.scrollLeft + pointInStage.x) / Math.max(1, stage.scrollWidth),
        contentFractionY: (stage.scrollTop + pointInStage.y) / Math.max(1, stage.scrollHeight),
        pointInStage,
      };
    }
    setZoomFactor(clampedZoomFactor);
  };
  // Syncs the stage's scroll position with a new zoom factor, before the browser paints: the spot under the pointer
  // (or the middle) stays where it was on screen.
  useLayoutEffect(() => {
    const stage = stageRef.current;
    const anchoredSpot = anchoredSpotRef.current;
    if (!stage || !anchoredSpot) return;
    anchoredSpotRef.current = null;
    stage.scrollLeft = anchoredSpot.contentFractionX * stage.scrollWidth - anchoredSpot.pointInStage.x;
    stage.scrollTop = anchoredSpot.contentFractionY * stage.scrollHeight - anchoredSpot.pointInStage.y;
  }, [zoomFactor]);
  // Zooms with Ctrl or Cmd and the wheel; the spot under the pointer stays where it is.
  const zoomWithWheel = useEffectEvent((event: WheelEvent) => {
    if (!event.ctrlKey && !event.metaKey) return;
    event.preventDefault();
    const stageBounds = stageRef.current!.getBoundingClientRect();
    const zoomPerUnit = event.deltaMode === WheelEvent.DOM_DELTA_LINE ? WHEEL_ZOOM_PER_LINE : WHEEL_ZOOM_PER_PIXEL;
    zoomTo(requestedZoomFactorRef.current * Math.exp(-event.deltaY * zoomPerUnit), {
      x: event.clientX - stageBounds.left,
      y: event.clientY - stageBounds.top,
    });
  });
  // Syncs a wheel listener with the stage, for zooming with Ctrl/Cmd and the wheel. Registered by hand instead of
  // `onWheel`: React listens passively, and `preventDefault` would do nothing.
  useEffect(() => {
    const stage = stageRef.current;
    if (!stage) return;
    const onWheel = (event: WheelEvent) => zoomWithWheel(event);
    stage.addEventListener("wheel", onWheel, { passive: false });
    return () => stage.removeEventListener("wheel", onWheel);
  }, []);
  return {
    zoomFactor,
    stageRef,
    zoomIn: () => zoomTo(requestedZoomFactorRef.current * ZOOM_STEP_FACTOR),
    zoomOut: () => zoomTo(requestedZoomFactorRef.current / ZOOM_STEP_FACTOR),
    resetZoom: () => zoomTo(1),
    canZoomIn: zoomFactor < MAX_ZOOM_FACTOR,
    canZoomOut: zoomFactor > 1,
  };
}
