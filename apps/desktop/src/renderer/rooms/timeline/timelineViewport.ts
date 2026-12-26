/**
 * The visible part of the time axis: how far it is zoomed and scrolled. It lives outside React, because zooming
 * and scrolling change it many times per second: the zoom is one CSS variable (`--axis-width`) on the scrolling
 * element, everything on the tracks is placed in fractions of that width, and the browser does the rest. The
 * variable is registered as not inheriting (`Timeline.module.css`), so a step costs layout only, not the style of
 * every item. React hears only of what it draws differently (the step of the ruler); whoever follows the viewport
 * itself (the minimap, the slider) subscribes and writes to its own element.
 */
import { getAxisFraction, getPlainDateTimeMsAtAxisFraction, type AxisRange } from "../../session/index.ts";
import { attachMiddleButtonPan } from "./middleButtonPan.ts";
import {
  clampPxPerMinute,
  getAxisWidthPx,
  getFitPxPerMinute,
  getPxPerMinuteAtSliderFraction,
  getScrollLeftPx,
  getTickStepDurationMs,
  getWheelZoomFactor,
  toSliderFraction,
} from "./axis.ts";

/** What of the viewport is worth keeping when the room is left and opened again. */
export interface RememberedViewport {
  /** The zoom in pixels per minute; `null` while the whole axis fits and shall keep fitting. */
  pxPerMinute: number | null;
  /**
   * The moment at the left edge of the visible part. A moment and not a fraction of the axis, so it stays put when the
   * axis spans another stretch by the time the room opens again.
   */
  startPlainDateTimeMs: number;
}

/** The viewport at one moment. */
interface TimelineViewportSnapshot {
  /** Distance between two times on the ruler at this zoom. */
  tickStepDurationMs: number;
  /** The zoom as a position of the slider, 0 (everything fits) to 1 (closest). */
  sliderFraction: number;
  /** The visible part as fractions of the axis: where it starts and how long it is. */
  viewportStartAxisFraction: number;
  viewportLengthAxisFraction: number;
}

/** A fraction of the axis to keep in place while zooming, and how far from the left edge of the visible part. */
interface KeptAxisFraction {
  axisFraction: number;
  atPx: number;
}

/** Marks the header of a track inside the scrolling element; the viewport reads the width of the headers from it. */
export const TRACK_HEADER_ATTRIBUTE = "data-track-header";

/** Where a revealed axis fraction comes to stand: this far into the visible part, from its left edge. */
const REVEAL_AT_VISIBLE_AXIS_FRACTION = 0.25;

/** A zoom this close to “everything fits” counts as fitting. */
const FIT_TOLERANCE = 1.001;

const WHOLE_AXIS: TimelineViewportSnapshot = {
  tickStepDurationMs: 0,
  sliderFraction: 0,
  viewportStartAxisFraction: 0,
  viewportLengthAxisFraction: 1,
};

/** Zoom and scroll position of one time axis. */
export class TimelineViewport {
  private axisRange: AxisRange;
  private readonly listeners = new Set<() => void>();
  private scroller: HTMLElement | null = null;
  /** `null`: not zoomed, the axis fills the visible width and keeps doing so when the window changes. */
  private chosenPxPerMinute: number | null;
  /** Scrolled to once, at the first `attach`; a later one (the element mounted anew) keeps the scroll position. */
  private pendingStartPlainDateTimeMs: number | null;
  private snapshot: TimelineViewportSnapshot;

  /**
   * @param axisRange The stretch of time the axis spans; `setAxisRange` changes it.
   * @param rememberedViewport Where the axis stood when the room was last open; without it the whole axis fits.
   */
  constructor(axisRange: AxisRange, rememberedViewport?: RememberedViewport) {
    this.axisRange = axisRange;
    this.chosenPxPerMinute = rememberedViewport?.pxPerMinute ?? null;
    this.pendingStartPlainDateTimeMs = rememberedViewport?.startPlainDateTimeMs ?? null;
    this.snapshot = { ...WHOLE_AXIS, tickStepDurationMs: getTickStepDurationMs(this.chosenPxPerMinute ?? 0) };
  }

  /**
   * Binds the viewport to the scrolling element of the tracks: measures it, follows its size, its scrolling and
   * the wheel, and lets the middle mouse button drag the view (`attachMiddleButtonPan`).
   *
   * @returns Lets go of the element again.
   */
  attach(element: HTMLElement): () => void {
    this.scroller = element;
    const startPlainDateTimeMs = this.pendingStartPlainDateTimeMs;
    this.pendingStartPlainDateTimeMs = null;
    this.applyZoom(
      this.chosenPxPerMinute,
      startPlainDateTimeMs === null
        ? undefined
        : { axisFraction: getAxisFraction(this.axisRange, startPlainDateTimeMs), atPx: 0 },
    );
    const resizeObserver = new ResizeObserver(() => this.applyZoom(this.chosenPxPerMinute));
    resizeObserver.observe(element);
    element.addEventListener("scroll", this.publishSnapshot, { passive: true });
    element.addEventListener("wheel", this.onWheel, { passive: false });
    const detachMiddleButtonPan = attachMiddleButtonPan(element);
    return () => {
      resizeObserver.disconnect();
      detachMiddleButtonPan();
      element.removeEventListener("scroll", this.publishSnapshot);
      element.removeEventListener("wheel", this.onWheel);
      this.scroller = null;
    };
  }

  /**
   * The axis spans another stretch of time (a file moved, a clock was synced); the moment at the left edge of the
   * visible part stays where it is.
   */
  setAxisRange(axisRange: AxisRange): void {
    const leftEdgePlainDateTimeMs = getPlainDateTimeMsAtAxisFraction(
      this.axisRange,
      this.snapshot.viewportStartAxisFraction,
    );
    this.axisRange = axisRange;
    this.applyZoom(this.chosenPxPerMinute, {
      axisFraction: getAxisFraction(axisRange, leftEdgePlainDateTimeMs),
      atPx: 0,
    });
  }

  /** Zooms to a position of the slider (0 … 1), keeping the middle of the visible part in place. */
  zoomToSliderFraction(sliderFraction: number): void {
    const middlePx = this.getVisibleWidthPx() / 2;
    this.applyZoom(getPxPerMinuteAtSliderFraction(sliderFraction, this.getFitPxPerMinute()), {
      axisFraction: this.getAxisFractionAt(middlePx),
      atPx: middlePx,
    });
  }

  /** Scrolls so that a fraction of the axis stands at the left edge of the visible part. */
  scrollToAxisFraction(startAxisFraction: number): void {
    if (!this.scroller) return;
    this.scroller.scrollLeft = getScrollLeftPx(startAxisFraction, 0, this.getAxisWidthPx());
  }

  /**
   * Brings a fraction of the axis into the visible part if it is outside: it then stands a quarter in from the left
   * edge, so there is room to see what comes. Does nothing while the fraction is visible.
   */
  revealAxisFraction(axisFraction: number): void {
    const { viewportStartAxisFraction, viewportLengthAxisFraction } = this.snapshot;
    const isVisible =
      axisFraction >= viewportStartAxisFraction &&
      axisFraction <= viewportStartAxisFraction + viewportLengthAxisFraction;
    if (!this.scroller || isVisible) return;
    this.scroller.scrollLeft = getScrollLeftPx(
      axisFraction,
      this.getVisibleWidthPx() * REVEAL_AT_VISIBLE_AXIS_FRACTION,
      this.getAxisWidthPx(),
    );
  }

  /**
   * The fraction of the axis under a point of the window (`clientX`), as a click on the tracks gives it.
   *
   * @returns `null` before the tracks are bound, and for a point over the headers in front of the track lanes.
   */
  getAxisFractionAtClientX(clientX: number): number | null {
    if (!this.scroller) return null;
    const atPx = clientX - this.scroller.getBoundingClientRect().left - this.getHeaderWidthPx();
    return atPx < 0 ? null : Math.min(1, Math.max(0, this.getAxisFractionAt(atPx)));
  }

  /** Hears every change of zoom or scroll position; returns the function for unsubscribing. Bound, for `useSyncExternalStore`. */
  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  };

  /** The viewport right now; the same object until something changes. Bound, for `useSyncExternalStore`. */
  getSnapshot = (): TimelineViewportSnapshot => this.snapshot;

  /** What to hand to the next `TimelineViewport` of this session, so it opens where this one stood. */
  getRememberedViewport(): RememberedViewport {
    return {
      pxPerMinute: this.chosenPxPerMinute,
      startPlainDateTimeMs: getPlainDateTimeMsAtAxisFraction(this.axisRange, this.snapshot.viewportStartAxisFraction),
    };
  }

  private getHeaderWidthPx(): number {
    return this.scroller?.querySelector<HTMLElement>(`[${TRACK_HEADER_ATTRIBUTE}]`)?.offsetWidth ?? 0;
  }

  private getVisibleWidthPx(): number {
    return this.scroller ? Math.max(0, this.scroller.clientWidth - this.getHeaderWidthPx()) : 0;
  }

  private getFitPxPerMinute(): number {
    return getFitPxPerMinute(this.axisRange, this.getVisibleWidthPx());
  }

  private getPxPerMinute(): number {
    return clampPxPerMinute(this.chosenPxPerMinute ?? 0, this.getFitPxPerMinute());
  }

  private getAxisWidthPx(): number {
    return getAxisWidthPx(this.axisRange, this.getPxPerMinute());
  }

  /** The fraction of the axis that stands `atPx` from the left edge of the visible part right now. */
  private getAxisFractionAt(atPx: number): number {
    const { viewportStartAxisFraction, viewportLengthAxisFraction } = this.snapshot;
    return viewportStartAxisFraction + (atPx / (this.getVisibleWidthPx() || 1)) * viewportLengthAxisFraction;
  }

  /** Measures the viewport anew and tells the listeners if anything changed. Bound, as a listener of `scroll`. */
  private publishSnapshot = (): void => {
    const scroller = this.scroller;
    if (!scroller) return;
    const visibleWidthPx = this.getVisibleWidthPx();
    const axisWidthPx = Math.max(visibleWidthPx, this.getAxisWidthPx());
    const nextSnapshot: TimelineViewportSnapshot = {
      tickStepDurationMs: getTickStepDurationMs(this.getPxPerMinute()),
      sliderFraction: toSliderFraction(this.getPxPerMinute(), this.getFitPxPerMinute()),
      viewportStartAxisFraction: axisWidthPx === 0 ? 0 : scroller.scrollLeft / axisWidthPx,
      viewportLengthAxisFraction: axisWidthPx === 0 ? 1 : visibleWidthPx / axisWidthPx,
    };
    const hasChanged = (Object.keys(nextSnapshot) as (keyof TimelineViewportSnapshot)[]).some(
      (key) => nextSnapshot[key] !== this.snapshot[key],
    );
    if (!hasChanged) return;
    this.snapshot = nextSnapshot;
    for (const listener of this.listeners) listener();
  };

  /**
   * Writes the zoom to the element and, with `keptAxisFraction`, scrolls so that this fraction of the axis stands
   * `atPx` from the left edge of the visible part.
   */
  private applyZoom(pxPerMinute: number | null, keptAxisFraction?: KeptAxisFraction): void {
    const scroller = this.scroller;
    if (!scroller) return;
    const fitPxPerMinute = this.getFitPxPerMinute();
    // At (almost) “everything fits” the zoom lets go again, so the axis follows the window.
    this.chosenPxPerMinute = pxPerMinute !== null && pxPerMinute > fitPxPerMinute * FIT_TOLERANCE ? pxPerMinute : null;
    const axisWidthPx = this.getAxisWidthPx();
    scroller.style.setProperty("--axis-width", `${Math.max(this.getVisibleWidthPx(), axisWidthPx)}px`);
    if (keptAxisFraction)
      scroller.scrollLeft = getScrollLeftPx(keptAxisFraction.axisFraction, keptAxisFraction.atPx, axisWidthPx);
    this.publishSnapshot();
  }

  /** Sideways travel and Shift scroll along the axis, as the browser does it; everything else zooms. Bound, as a listener. */
  private onWheel = (event: WheelEvent): void => {
    const scroller = this.scroller;
    if (!scroller || event.shiftKey || Math.abs(event.deltaX) > Math.abs(event.deltaY)) return;
    event.preventDefault();
    const trackLanesLeftPx = scroller.getBoundingClientRect().left + this.getHeaderWidthPx();
    const atPx = Math.max(0, event.clientX - trackLanesLeftPx);
    const zoomFactor = getWheelZoomFactor(event.deltaY, event.deltaMode, event.ctrlKey, this.getVisibleWidthPx());
    this.applyZoom(clampPxPerMinute(this.getPxPerMinute() * zoomFactor, this.getFitPxPerMinute()), {
      axisFraction: this.getAxisFractionAt(atPx),
      atPx,
    });
  };
}
