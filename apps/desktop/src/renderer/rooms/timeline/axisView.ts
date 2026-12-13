/**
 * The visible stretch of the time axis: how far it is zoomed and scrolled. It lives outside React, because zooming
 * and scrolling change it many times per second: the zoom is one CSS variable (`--axis-width`) on the scrolling
 * element, everything on the tracks is placed in fractions of that width, and the browser does the rest. The
 * variable is registered as not inheriting (`TrackList.module.css`), so a step costs layout only, not the style of every item. React hears
 * only of what it draws differently (the step of the ruler); whoever follows the stretch itself (the day strip, the
 * slider) subscribes and writes to its own element.
 */
import {
  clampPxPerMinute,
  getAxisWidthPx,
  getFitPxPerMinute,
  getPlainDateTimeMsAtAxisFraction,
  getPxPerMinuteAtSliderFraction,
  getScrollLeftPx,
  getAxisFraction,
  getTickStepDurationMs,
  getWheelZoomFactor,
  toSliderFraction,
  type AxisRange,
} from "./axis.ts";

/** Marks the header of a row inside the scrolling element; the controller reads the width of the headers from it. */
export const AXIS_HEADER_ATTRIBUTE = "data-axis-header";

/** What of the stretch is worth keeping when the room is left and opened again. */
export interface RememberedAxisView {
  /** The zoom in pixels per minute; `null` while the whole axis fits and shall keep fitting. */
  pxPerMinute: number | null;
  /**
   * The moment at the left edge of the visible part. A moment and not a fraction of the axis, so it stays put when the
   * axis spans another stretch by the time the room opens again.
   */
  startPlainDateTimeMs: number;
}

/** The visible stretch at one moment. */
interface AxisViewSnapshot {
  /** Distance between two times on the ruler at this zoom. */
  tickStepDurationMs: number;
  /** The zoom as a position of the slider, 0 (everything fits) to 1 (closest). */
  sliderFraction: number;
  /** The visible part as fractions of the axis: where it starts and how long it is. */
  windowStartAxisFraction: number;
  windowLengthAxisFraction: number;
}

/** Zoom and scroll position of one time axis. */
export interface AxisView {
  /**
   * Binds the controller to the scrolling element of the tracks: measures it, follows its size, its scrolling and
   * the wheel.
   *
   * @returns Lets go of the element again.
   */
  attach: (scroller: HTMLElement) => () => void;
  /** Zooms to a position of the slider (0 … 1), keeping the middle of the visible part in place. */
  zoomToSliderFraction: (sliderFraction: number) => void;
  /**
   * The axis spans another stretch of time (a file moved, a clock was synced); the moment at the left edge of the
   * visible part stays where it is.
   */
  setRange: (range: AxisRange) => void;
  /**
   * The fraction of the axis under a point of the window (`clientX`), as a click on the tracks gives it.
   *
   * @returns `null` before the tracks are bound, and for a point over the headers in front of the lanes.
   */
  getAxisFractionAtClientX: (clientX: number) => number | null;
  /**
   * Brings a fraction of the axis into the visible part if it is outside: it then stands a quarter in from the left
   * edge, so there is room to see what comes. Does nothing while the fraction is visible.
   */
  revealAxisFraction: (axisFraction: number) => void;
  /** Scrolls so that a fraction of the axis stands at the left edge of the visible part. */
  scrollToAxisFraction: (startAxisFraction: number) => void;
  /** Hears every change of zoom or scroll position; returns the function for unsubscribing. */
  subscribe: (listener: () => void) => () => void;
  getSnapshot: () => AxisViewSnapshot;
  /** What to hand to the next `createAxisView` of this session, so it opens where this one stood. */
  getRememberedAxisView: () => RememberedAxisView;
}

/** Where a revealed axis fraction comes to stand: this far into the visible part, from its left edge. */
const REVEAL_AT_VISIBLE_AXIS_FRACTION = 0.25;

/** A zoom this close to “everything fits” counts as fitting. */
const FIT_TOLERANCE = 1.001;

const WHOLE_AXIS: AxisViewSnapshot = {
  tickStepDurationMs: 0,
  sliderFraction: 0,
  windowStartAxisFraction: 0,
  windowLengthAxisFraction: 1,
};

/**
 * Creates the controller for one time axis.
 *
 * @param firstRange The stretch of time the axis spans; `setRange` changes it.
 * @param rememberedAxisView Where the axis stood when the room was last open; without it the whole axis fits.
 */
// long-function: one closure holds the element and the zoom; split up, every part would need both handed in
export function createAxisView(firstRange: AxisRange, rememberedAxisView?: RememberedAxisView): AxisView {
  let range = firstRange;
  const listeners = new Set<() => void>();
  let scroller: HTMLElement | null = null;
  // `null`: not zoomed, the axis fills the visible width and keeps doing so when the window changes.
  let chosenPxPerMinute = rememberedAxisView?.pxPerMinute ?? null;
  // Scrolled to once, at the first `attach`; a later one (the element mounted anew) keeps the scroll position.
  let pendingStartPlainDateTimeMs = rememberedAxisView?.startPlainDateTimeMs ?? null;
  let snapshot: AxisViewSnapshot = {
    ...WHOLE_AXIS,
    tickStepDurationMs: getTickStepDurationMs(chosenPxPerMinute ?? 0),
  };

  const getHeaderWidthPx = () => scroller?.querySelector<HTMLElement>(`[${AXIS_HEADER_ATTRIBUTE}]`)?.offsetWidth ?? 0;
  const getVisibleWidthPx = () => (scroller ? Math.max(0, scroller.clientWidth - getHeaderWidthPx()) : 0);
  const getCurrentFitPxPerMinute = () => getFitPxPerMinute(range, getVisibleWidthPx());
  const getPxPerMinute = () => clampPxPerMinute(chosenPxPerMinute ?? 0, getCurrentFitPxPerMinute());

  const publishSnapshot = () => {
    if (!scroller) return;
    const visibleWidthPx = getVisibleWidthPx();
    const axisWidthPx = Math.max(visibleWidthPx, getAxisWidthPx(range, getPxPerMinute()));
    const nextSnapshot: AxisViewSnapshot = {
      tickStepDurationMs: getTickStepDurationMs(getPxPerMinute()),
      sliderFraction: toSliderFraction(getPxPerMinute(), getCurrentFitPxPerMinute()),
      windowStartAxisFraction: axisWidthPx === 0 ? 0 : scroller.scrollLeft / axisWidthPx,
      windowLengthAxisFraction: axisWidthPx === 0 ? 1 : visibleWidthPx / axisWidthPx,
    };
    const hasChanged = (Object.keys(nextSnapshot) as (keyof AxisViewSnapshot)[]).some(
      (key) => nextSnapshot[key] !== snapshot[key],
    );
    if (!hasChanged) return;
    snapshot = nextSnapshot;
    for (const listener of listeners) listener();
  };

  /**
   * Writes the zoom to the element and, with `keptAxisFraction`, scrolls so that this fraction of the axis stands `atPx` from
   * the left edge of the visible part.
   */
  const applyZoom = (pxPerMinute: number | null, keptAxisFraction?: { axisFraction: number; atPx: number }) => {
    if (!scroller) return;
    const fitPxPerMinute = getCurrentFitPxPerMinute();
    // At (almost) “everything fits” the zoom lets go again, so the axis follows the window.
    chosenPxPerMinute = pxPerMinute !== null && pxPerMinute > fitPxPerMinute * FIT_TOLERANCE ? pxPerMinute : null;
    const axisWidthPx = getAxisWidthPx(range, getPxPerMinute());
    scroller.style.setProperty("--axis-width", `${Math.max(getVisibleWidthPx(), axisWidthPx)}px`);
    if (keptAxisFraction)
      scroller.scrollLeft = getScrollLeftPx(keptAxisFraction.axisFraction, keptAxisFraction.atPx, axisWidthPx);
    publishSnapshot();
  };

  /** The fraction of the axis that stands `atPx` from the left edge of the visible part right now. */
  const getAxisFractionAt = (atPx: number) =>
    snapshot.windowStartAxisFraction + (atPx / (getVisibleWidthPx() || 1)) * snapshot.windowLengthAxisFraction;

  const onWheel = (event: WheelEvent) => {
    // Sideways travel and Shift scroll along the axis, as the browser does it; everything else zooms.
    if (!scroller || event.shiftKey || Math.abs(event.deltaX) > Math.abs(event.deltaY)) return;
    event.preventDefault();
    const lanesLeftPx = scroller.getBoundingClientRect().left + getHeaderWidthPx();
    const atPx = Math.max(0, event.clientX - lanesLeftPx);
    const zoomFactor = getWheelZoomFactor(event.deltaY, event.deltaMode, event.ctrlKey, getVisibleWidthPx());
    applyZoom(clampPxPerMinute(getPxPerMinute() * zoomFactor, getCurrentFitPxPerMinute()), {
      axisFraction: getAxisFractionAt(atPx),
      atPx,
    });
  };

  return {
    attach(element) {
      scroller = element;
      const startPlainDateTimeMs = pendingStartPlainDateTimeMs;
      pendingStartPlainDateTimeMs = null;
      applyZoom(
        chosenPxPerMinute,
        startPlainDateTimeMs === null
          ? undefined
          : { axisFraction: getAxisFraction(range, startPlainDateTimeMs), atPx: 0 },
      );
      const resizeObserver = new ResizeObserver(() => applyZoom(chosenPxPerMinute));
      resizeObserver.observe(element);
      element.addEventListener("scroll", publishSnapshot, { passive: true });
      element.addEventListener("wheel", onWheel, { passive: false });
      return () => {
        resizeObserver.disconnect();
        element.removeEventListener("scroll", publishSnapshot);
        element.removeEventListener("wheel", onWheel);
        scroller = null;
      };
    },
    setRange(nextRange) {
      const leftEdgePlainDateTimeMs = getPlainDateTimeMsAtAxisFraction(range, snapshot.windowStartAxisFraction);
      range = nextRange;
      applyZoom(chosenPxPerMinute, { axisFraction: getAxisFraction(nextRange, leftEdgePlainDateTimeMs), atPx: 0 });
    },
    zoomToSliderFraction(sliderFraction) {
      const middlePx = getVisibleWidthPx() / 2;
      applyZoom(getPxPerMinuteAtSliderFraction(sliderFraction, getCurrentFitPxPerMinute()), {
        axisFraction: getAxisFractionAt(middlePx),
        atPx: middlePx,
      });
    },
    scrollToAxisFraction(startAxisFraction) {
      if (!scroller) return;
      scroller.scrollLeft = getScrollLeftPx(startAxisFraction, 0, getAxisWidthPx(range, getPxPerMinute()));
    },
    revealAxisFraction(axisFraction) {
      const { windowStartAxisFraction, windowLengthAxisFraction } = snapshot;
      if (
        !scroller ||
        (axisFraction >= windowStartAxisFraction && axisFraction <= windowStartAxisFraction + windowLengthAxisFraction)
      )
        return;
      const axisWidthPx = getAxisWidthPx(range, getPxPerMinute());
      scroller.scrollLeft = getScrollLeftPx(
        axisFraction,
        getVisibleWidthPx() * REVEAL_AT_VISIBLE_AXIS_FRACTION,
        axisWidthPx,
      );
    },
    getAxisFractionAtClientX(clientX) {
      if (!scroller) return null;
      const atPx = clientX - scroller.getBoundingClientRect().left - getHeaderWidthPx();
      return atPx < 0 ? null : Math.min(1, Math.max(0, getAxisFractionAt(atPx)));
    },
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    getSnapshot: () => snapshot,
    getRememberedAxisView: () => ({
      pxPerMinute: chosenPxPerMinute,
      startPlainDateTimeMs: getPlainDateTimeMsAtAxisFraction(range, snapshot.windowStartAxisFraction),
    }),
  };
}
