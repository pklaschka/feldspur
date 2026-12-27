/**
 * The visible part of the time axis: how far it is zoomed and scrolled. It lives outside React, because zooming
 * and scrolling change it many times per second: the zoom is one CSS variable (`--laid-out-width`) on the scrolling
 * element, everything on the tracks is placed in fractions of the axis, and the browser does the rest. The
 * variable is registered as not inheriting (`Timeline.module.css`), so a step costs layout only, not the style of
 * every item.
 *
 * An axis over months or years is, zoomed in, wider than the browser can lay out. The track lanes then hold only a part
 * of it (`getLaidOutPart`), and the scroll position counts from the start of that part. Before scrolling or zooming
 * reaches its end, the next part takes its place: two more variables, which `--axis-place()` reads
 * (`styles/functions.css`), move everything at once, and the scroll position jumps along, so that on screen nothing
 * moves. Everyone else hears only of fractions of the whole axis.
 *
 * React hears only of what it draws differently (the step of the ruler); whoever follows the viewport
 * itself (the minimap, the slider) subscribes and writes to its own element.
 */
import {
  formatPercent,
  getAxisFraction,
  getPlainDateTimeMsAtAxisFraction,
  type AxisRange,
} from "../../session/index.ts";
import { attachMiddleButtonPan } from "./middleButtonPan.ts";
import {
  clampPxPerMinute,
  getAxisFractionAtScrollLeft,
  getAxisWidthPx,
  getLaidOutPart,
  getPxPerMinuteAtSliderFraction,
  getScrollLeftPx,
  getViewportStartAxisFraction,
  getWheelZoomFactor,
  getZoomRange,
  toSliderFraction,
  WHOLE_AXIS_PART,
  type AxisPart,
  type ZoomRange,
} from "./axis.ts";
import { getTickStep, type TickStep } from "./ruler.ts";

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
  /** Distance between two ticks of the ruler at this zoom; `null` until the element is measured, and none is drawn. */
  tickStep: TickStep | null;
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

/** Where an element on the tracks lies, as its inline style says it to the stylesheet (`toCSSVars`). */
const PLACE_PROPERTIES = ["--start-axis-fraction", "--axis-fraction"] as const;
const PLACED_ELEMENT_SELECTOR = PLACE_PROPERTIES.map((property) => `[style*="${property}:"]`).join(", ");

/** A zoom this close to “everything fits” counts as fitting. */
const FIT_TOLERANCE = 1.001;

const WHOLE_AXIS: TimelineViewportSnapshot = {
  tickStep: null,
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
  /** Scrolled to once, at the first `attach`; a later one (the element mounted anew) keeps what was in sight. */
  private pendingStartPlainDateTimeMs: number | null;
  /** The part of the axis the track lanes hold; the scroll position counts from its start. */
  private laidOutPart: AxisPart = WHOLE_AXIS_PART;
  /**
   * Where the viewport last scrolled to by itself, and the scroll position the browser made of it. The browser rounds
   * to whole pixels, and each may be a day while zoomed out: read back, a place would drift with every step of the zoom.
   */
  private ownScroll = { scrollLeftPx: 0, startAxisFraction: 0 };
  private snapshot: TimelineViewportSnapshot;

  /**
   * @param axisRange The stretch of time the axis spans; `setAxisRange` changes it.
   * @param rememberedViewport Where the axis stood when the room was last open; without it the whole axis fits.
   */
  constructor(axisRange: AxisRange, rememberedViewport?: RememberedViewport) {
    this.axisRange = axisRange;
    this.chosenPxPerMinute = rememberedViewport?.pxPerMinute ?? null;
    this.pendingStartPlainDateTimeMs = rememberedViewport?.startPlainDateTimeMs ?? null;
    this.snapshot = WHOLE_AXIS;
  }

  /**
   * Binds the viewport to the scrolling element of the tracks: measures it, follows its size, its scrolling and
   * the wheel, and lets the middle mouse button drag the view (`attachMiddleButtonPan`).
   *
   * @returns Lets go of the element again.
   */
  attach(element: HTMLElement): () => void {
    this.scroller = element;
    this.writeLaidOutPart(this.laidOutPart);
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
    element.addEventListener("scroll", this.onScroll, { passive: true });
    element.addEventListener("focusin", this.onFocusIn);
    element.addEventListener("wheel", this.onWheel, { passive: false });
    const detachMiddleButtonPan = attachMiddleButtonPan(element);
    return () => {
      resizeObserver.disconnect();
      detachMiddleButtonPan();
      element.removeEventListener("scroll", this.onScroll);
      element.removeEventListener("focusin", this.onFocusIn);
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
    this.applyZoom(getPxPerMinuteAtSliderFraction(sliderFraction, this.getZoomRange()), {
      axisFraction: this.getAxisFractionAt(middlePx),
      atPx: middlePx,
    });
  }

  /** Scrolls so that a fraction of the axis stands at the left edge of the visible part. */
  scrollToAxisFraction(startAxisFraction: number): void {
    this.scrollTo({ axisFraction: startAxisFraction, atPx: 0 });
    this.publishSnapshot();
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
    const visibleWidthPx = this.getVisibleWidthPx();
    // Not on screen yet, the tracks have no width and no part of the axis that could be brought into sight.
    if (isVisible || visibleWidthPx === 0) return;
    this.scrollTo({ axisFraction, atPx: visibleWidthPx * REVEAL_AT_VISIBLE_AXIS_FRACTION });
    this.publishSnapshot();
  }

  /**
   * Brings an element on the tracks into the visible part if it lies outside the part of the axis that is laid out, where
   * the browser cannot scroll to it. One that is laid out, be it in part, is left to the browser. Bound, to be handed on.
   */
  revealUnlessLaidOut = (element: Element): void => {
    const placedElement = element.closest<HTMLElement>(PLACED_ELEMENT_SELECTOR);
    if (!placedElement || !this.scroller?.contains(placedElement)) return;
    const [place] = PLACE_PROPERTIES.flatMap((property) => placedElement.style.getPropertyValue(property) || []);
    const axisFraction = Number.parseFloat(place!) / 100;
    // A mark has no length of its own.
    const elementLengthAxisFraction =
      (Number.parseFloat(placedElement.style.getPropertyValue("--length-axis-fraction")) || 0) / 100;
    const { startAxisFraction, lengthAxisFraction } = this.laidOutPart;
    const isLaidOut =
      axisFraction + elementLengthAxisFraction >= startAxisFraction &&
      axisFraction <= startAxisFraction + lengthAxisFraction;
    if (!isLaidOut) this.revealAxisFraction(axisFraction);
  };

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

  private getZoomRange(): ZoomRange {
    return getZoomRange(this.axisRange, this.getVisibleWidthPx());
  }

  private getPxPerMinute(): number {
    return clampPxPerMinute(this.chosenPxPerMinute ?? 0, this.getZoomRange());
  }

  private getAxisWidthPx(): number {
    return getAxisWidthPx(this.axisRange, this.getPxPerMinute());
  }

  /** The fraction of the axis that stands `atPx` from the left edge of the visible part right now. */
  private getAxisFractionAt(atPx: number): number {
    const { viewportStartAxisFraction, viewportLengthAxisFraction } = this.snapshot;
    return viewportStartAxisFraction + (atPx / (this.getVisibleWidthPx() || 1)) * viewportLengthAxisFraction;
  }

  /** How wide the axis is right now if it were laid out as a whole: at least as wide as what one sees. */
  private getShownAxisWidthPx(): number {
    return Math.max(this.getVisibleWidthPx(), this.getAxisWidthPx());
  }

  /** What of the axis is in sight, as the element is scrolled right now. */
  private getVisiblePart(): AxisPart {
    const axisWidthPx = this.getShownAxisWidthPx();
    const scrollLeftPx = this.scroller?.scrollLeft ?? 0;
    return {
      startAxisFraction:
        scrollLeftPx === this.ownScroll.scrollLeftPx
          ? this.ownScroll.startAxisFraction
          : getAxisFractionAtScrollLeft(scrollLeftPx, this.laidOutPart, axisWidthPx),
      lengthAxisFraction: axisWidthPx === 0 ? 1 : this.getVisibleWidthPx() / axisWidthPx,
    };
  }

  /** Measures the viewport anew and tells the listeners if anything changed. */
  private publishSnapshot(): void {
    if (!this.scroller) return;
    const visiblePart = this.getVisiblePart();
    const nextSnapshot: TimelineViewportSnapshot = {
      tickStep: getTickStep(this.getPxPerMinute()),
      sliderFraction: toSliderFraction(this.getPxPerMinute(), this.getZoomRange()),
      viewportStartAxisFraction: visiblePart.startAxisFraction,
      viewportLengthAxisFraction: visiblePart.lengthAxisFraction,
    };
    const hasChanged = (Object.keys(nextSnapshot) as (keyof TimelineViewportSnapshot)[]).some(
      (key) => nextSnapshot[key] !== this.snapshot[key],
    );
    if (!hasChanged) return;
    this.snapshot = nextSnapshot;
    for (const listener of this.listeners) listener();
  }

  /**
   * Writes the zoom to the element and scrolls so that `keptAxisFraction` stands `atPx` from the left edge of the
   * visible part; without it, what stood at the left edge stays there.
   */
  private applyZoom(
    pxPerMinute: number | null,
    keptAxisFraction: KeptAxisFraction = { axisFraction: this.snapshot.viewportStartAxisFraction, atPx: 0 },
  ): void {
    if (!this.scroller) return;
    const { fitPxPerMinute } = this.getZoomRange();
    // At (almost) “everything fits” the zoom lets go again, so the axis follows the window.
    this.chosenPxPerMinute = pxPerMinute !== null && pxPerMinute > fitPxPerMinute * FIT_TOLERANCE ? pxPerMinute : null;
    this.scrollTo(keptAxisFraction);
    this.publishSnapshot();
  }

  /**
   * Scrolls so that a fraction of the axis stands `atPx` from the left edge of the visible part, and lays out another
   * part of the axis where this one does not reach.
   */
  private scrollTo({ axisFraction, atPx }: KeptAxisFraction): void {
    const scroller = this.scroller;
    if (!scroller) return;
    const axisWidthPx = this.getShownAxisWidthPx();
    const visibleWidthPx = this.getVisibleWidthPx();
    const startAxisFraction = getViewportStartAxisFraction(axisFraction, atPx, axisWidthPx, visibleWidthPx);
    const lengthAxisFraction = axisWidthPx === 0 ? 1 : visibleWidthPx / axisWidthPx;
    const laidOutPart = getLaidOutPart(this.laidOutPart, { startAxisFraction, lengthAxisFraction }, axisWidthPx);
    if (laidOutPart !== this.laidOutPart) this.writeLaidOutPart(laidOutPart);
    scroller.style.setProperty("--laid-out-width", `${laidOutPart.lengthAxisFraction * axisWidthPx}px`);
    scroller.scrollLeft = getScrollLeftPx(startAxisFraction, laidOutPart, axisWidthPx);
    this.ownScroll = { scrollLeftPx: scroller.scrollLeft, startAxisFraction };
  }

  /** Has the track lanes hold a part of the axis. The variables inherit, so this costs the style of every item once. */
  private writeLaidOutPart(laidOutPart: AxisPart): void {
    this.laidOutPart = laidOutPart;
    const { style } = this.scroller!;
    style.setProperty("--laid-out-start-axis-fraction", formatPercent(laidOutPart.startAxisFraction));
    style.setProperty("--axis-per-laid-out-part", String(1 / laidOutPart.lengthAxisFraction));
  }

  /** Follows the scrolling, and lays out the next part of the axis before it reaches the end of this one. Bound, as a listener. */
  private onScroll = (): void => {
    const visiblePart = this.getVisiblePart();
    if (getLaidOutPart(this.laidOutPart, visiblePart, this.getShownAxisWidthPx()) !== this.laidOutPart)
      this.scrollTo({ axisFraction: visiblePart.startAxisFraction, atPx: 0 });
    this.publishSnapshot();
  };

  /** The keyboard reaches every item on the axis, also one outside the part that is laid out. Bound, as a listener. */
  private onFocusIn = (event: FocusEvent): void => this.revealUnlessLaidOut(event.target as Element);

  /** Sideways travel and Shift scroll along the axis, as the browser does it; everything else zooms. Bound, as a listener. */
  private onWheel = (event: WheelEvent): void => {
    const scroller = this.scroller;
    if (!scroller || event.shiftKey || Math.abs(event.deltaX) > Math.abs(event.deltaY)) return;
    event.preventDefault();
    const trackLanesLeftPx = scroller.getBoundingClientRect().left + this.getHeaderWidthPx();
    const atPx = Math.max(0, event.clientX - trackLanesLeftPx);
    const zoomFactor = getWheelZoomFactor(event.deltaY, event.deltaMode, event.ctrlKey, this.getVisibleWidthPx());
    this.applyZoom(clampPxPerMinute(this.getPxPerMinute() * zoomFactor, this.getZoomRange()), {
      axisFraction: this.getAxisFractionAt(atPx),
      atPx,
    });
  };
}
