/**
 * The visible part of the time axis: how far it is zoomed and scrolled. It lives outside React, because zooming
 * and scrolling change it many times per second: the zoom is one CSS variable (`--laid-out-width`) on the scrolling
 * element, everything on the tracks is placed in fractions of the axis, and the browser does the rest. The
 * variable is registered as not inheriting (`Timeline.module.css`), so a step costs layout only, not the style of
 * every item.
 *
 * One can scroll a little past the first and the last thing on the axis, by a share of what is in sight
 * (`getScrollablePart`). The browser itself stops there, whatever scrolls, because the track lanes hold no more of the
 * axis than that. Which part they hold is said by two more variables, which `--axis-place()` reads
 * (`styles/functions.css`); they inherit, so they change only when the zoom has left too much or too little room.
 *
 * An axis over months or years is, zoomed in, wider than the browser can lay out. The track lanes then hold only a
 * stretch around what is in sight (`getLaidOutPart`), and the scroll position counts from the start of that part.
 * Before scrolling or zooming reaches its end, the next part takes its place: the two variables move everything at
 * once, and the scroll position jumps along, so that on screen nothing moves. Everyone else is told only fractions of
 * the whole axis.
 *
 * React is told only what it draws differently (the step of the ruler); whoever follows the viewport
 * itself (the minimap, the slider) subscribes and writes to its own element.
 */
import {
  clampToRange,
  formatPercent,
  getAxisFraction,
  getPlainDateTimeMsAtAxisFraction,
  type AxisRange,
} from "../../../session/index.ts";
import { attachMiddleButtonPan } from "./middleButtonPan.ts";
import {
  areAxisPartsTouching,
  clampPxPerMinute,
  findMiddleOfAllInSight,
  getAxisFractionAtScrollLeft,
  getAxisWidthPx,
  getLaidOutPart,
  getPxPerMinuteAtSliderFraction,
  getScrollablePart,
  getScrolledFraction,
  getScrollLeftPx,
  getViewportStartAxisFraction,
  getWheelZoomFactor,
  getZoomRange,
  toSliderFraction,
  WHOLE_AXIS_PART,
  type AxisPart,
  type KeptAxisFraction,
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

/** What the viewport shows right now: its zoom and its visible part. */
interface TimelineViewState {
  /** Distance between two ticks of the ruler at this zoom; `null` until the element is measured, and none is drawn. */
  tickStep: TickStep | null;
  /** The zoom as a position of the slider, 0 (everything fits) to 1 (closest). */
  sliderFraction: number;
  /** The visible part as fractions of the axis: where it starts and how long it is. */
  viewportStartAxisFraction: number;
  viewportLengthAxisFraction: number;
  /**
   * How far one has scrolled, from 0 at the first end one can scroll to until 1 at the last; 0 if there is nothing to
   * scroll.
   */
  scrolledFraction: number;
}

/** Marks the header of a track inside the scrolling element; the viewport reads the width of the headers from it. */
export const TRACK_HEADER_ATTRIBUTE = "data-track-header";

/** Where a revealed axis fraction comes to stand: this far into the visible part, from its left edge. */
const REVEAL_AT_VISIBLE_AXIS_FRACTION = 0.25;

/** Where an element on the tracks lies, as its inline style says it to the stylesheet (`toCSSVars`). */
const PLACE_PROPERTIES = ["--start-axis-fraction", "--axis-fraction"] as const;
const PLACED_ELEMENT_SELECTOR = PLACE_PROPERTIES.map((property) => `[style*="${property}:"]`).join(", ");

/** A zoom this close to “everything fits” counts as fitting. */
const FIT_TOLERANCE_FACTOR = 1.001;

const WHOLE_AXIS: TimelineViewState = {
  tickStep: null,
  sliderFraction: 0,
  viewportStartAxisFraction: 0,
  viewportLengthAxisFraction: 1,
  scrolledFraction: 0,
};

/** Zoom and scroll position of one time axis. */
export class TimelineViewport {
  private axisRange: AxisRange;
  /** From the first to the last thing on the axis; one can scroll a little past both. */
  private occupiedRange: AxisRange;
  /**
   * Where the playhead was brought into view outside of `occupiedRange` (a typed time): one can scroll there as long as
   * it stands out there. `null` otherwise, also when it was put there by a click in the empty end of the axis.
   */
  private revealedPlayheadPlainDateTimeMs: number | null = null;
  private readonly listeners = new Set<() => void>();
  private scroller: HTMLElement | null = null;
  /** `null`: not zoomed, the axis fills the visible width and keeps doing so when the window changes. */
  private chosenPxPerMinute: number | null;
  /** Scrolled to once, at the first `attach`; a later one (the element mounted anew) keeps what was in sight. */
  private pendingStartPlainDateTimeMs: number | null;
  /** The part of the axis one can scroll to. */
  private scrollablePart: AxisPart = WHOLE_AXIS_PART;
  /** The part of the axis the track lanes hold; the scroll position counts from its start. */
  private laidOutPart: AxisPart = WHOLE_AXIS_PART;
  /**
   * Where the viewport last scrolled to by itself, and the scroll position the browser made of it. The browser rounds
   * to whole pixels, and each may be a day while zoomed out: read back, a place would drift with every step of the
   * zoom.
   */
  private lastProgrammaticScrollPosition = { scrollLeftPx: 0, startAxisFraction: 0 };
  private viewState: TimelineViewState;

  /**
   * @param axisRange The stretch of time the axis spans; `setAxisRange` changes it.
   * @param occupiedRange From the first to the last thing on the axis (`getOccupiedRange`).
   * @param rememberedViewport Where the axis stood when the room was last open; without it the whole axis fits.
   */
  constructor(axisRange: AxisRange, occupiedRange: AxisRange, rememberedViewport?: RememberedViewport) {
    this.axisRange = axisRange;
    this.occupiedRange = occupiedRange;
    this.chosenPxPerMinute = rememberedViewport?.pxPerMinute ?? null;
    this.pendingStartPlainDateTimeMs = rememberedViewport?.startPlainDateTimeMs ?? null;
    this.viewState = WHOLE_AXIS;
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
   * The axis or what lies on it spans another stretch of time (a file moved, a clock was synced); the moment at the
   * left edge of the visible part stays where it is.
   */
  setAxisRange(axisRange: AxisRange, occupiedRange: AxisRange): void {
    const leftEdgePlainDateTimeMs = getPlainDateTimeMsAtAxisFraction(
      this.axisRange,
      this.viewState.viewportStartAxisFraction,
    );
    this.axisRange = axisRange;
    this.occupiedRange = occupiedRange;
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
    this.publishViewState();
  }

  /**
   * Keeps the playhead in sight wherever it is put, also outside of everything on the axis: one can then scroll as far
   * as it stands.
   */
  followPlayhead(playheadPlainDateTimeMs: number): void {
    const axisFraction = getAxisFraction(this.axisRange, playheadPlainDateTimeMs);
    const isOutside = clampToRange(this.occupiedRange, playheadPlainDateTimeMs) !== playheadPlainDateTimeMs;
    const wasRevealed = this.revealedPlayheadPlainDateTimeMs !== null;
    const isRevealed = isOutside && (wasRevealed || !this.isAxisFractionVisible(axisFraction));
    this.revealedPlayheadPlainDateTimeMs = isRevealed ? playheadPlainDateTimeMs : null;
    this.revealAxisFraction(axisFraction);
  }

  /**
   * Brings a fraction of the axis into the visible part if it is outside: it then stands a quarter in from the left
   * edge, so there is room to see what comes. Does nothing while the fraction is visible.
   */
  revealAxisFraction(axisFraction: number): void {
    const visibleWidthPx = this.getVisibleWidthPx();
    // Not on screen yet, the tracks have no width and no part of the axis that could be brought into sight.
    if (this.isAxisFractionVisible(axisFraction) || visibleWidthPx === 0) return;
    this.updateScrollablePart();
    this.scrollTo({ axisFraction, atPx: visibleWidthPx * REVEAL_AT_VISIBLE_AXIS_FRACTION });
    this.publishViewState();
  }

  /**
   * Brings an element on the tracks into the visible part if it lies outside the part of the axis that is laid out,
   * where the browser cannot scroll to it. One that is laid out, be it in part, is left to the browser. Bound, to be
   * handed on.
   */
  revealUnlessLaidOut = (element: Element): void => {
    const placedElement = element.closest<HTMLElement>(PLACED_ELEMENT_SELECTOR);
    if (!placedElement || !this.scroller?.contains(placedElement)) return;
    const [place] = PLACE_PROPERTIES.flatMap((property) => placedElement.style.getPropertyValue(property) || []);
    if (place === undefined) return;
    const startAxisFraction = Number.parseFloat(place) / 100;
    // A mark has no length of its own.
    const lengthAxisFraction =
      (Number.parseFloat(placedElement.style.getPropertyValue("--length-axis-fraction")) || 0) / 100;
    if (!areAxisPartsTouching({ startAxisFraction, lengthAxisFraction }, this.laidOutPart))
      this.revealAxisFraction(startAxisFraction);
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

  /**
   * Listens to every change of zoom or scroll position; returns the function for unsubscribing. Bound, for
   * `useSyncExternalStore`.
   */
  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  };

  /** The viewport right now; the same object until something changes. Bound, for `useSyncExternalStore`. */
  getViewState = (): TimelineViewState => this.viewState;

  /** What to hand to the next `TimelineViewport` of this session, so it opens where this one stood. */
  getRememberedViewport(): RememberedViewport {
    return {
      pxPerMinute: this.chosenPxPerMinute,
      startPlainDateTimeMs: getPlainDateTimeMsAtAxisFraction(this.axisRange, this.viewState.viewportStartAxisFraction),
    };
  }

  private isAxisFractionVisible(axisFraction: number): boolean {
    const { viewportStartAxisFraction, viewportLengthAxisFraction } = this.viewState;
    return (
      axisFraction >= viewportStartAxisFraction &&
      axisFraction <= viewportStartAxisFraction + viewportLengthAxisFraction
    );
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
    const { viewportStartAxisFraction, viewportLengthAxisFraction } = this.viewState;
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
        scrollLeftPx === this.lastProgrammaticScrollPosition.scrollLeftPx
          ? this.lastProgrammaticScrollPosition.startAxisFraction
          : getAxisFractionAtScrollLeft(scrollLeftPx, this.laidOutPart, axisWidthPx),
      lengthAxisFraction: axisWidthPx === 0 ? 1 : this.getVisibleWidthPx() / axisWidthPx,
    };
  }

  /** Measures the viewport anew and tells the listeners if anything changed. */
  private publishViewState(): void {
    if (!this.scroller) return;
    const visiblePart = this.getVisiblePart();
    const nextViewState: TimelineViewState = {
      tickStep: getTickStep(this.getPxPerMinute()),
      sliderFraction: toSliderFraction(this.getPxPerMinute(), this.getZoomRange()),
      viewportStartAxisFraction: visiblePart.startAxisFraction,
      viewportLengthAxisFraction: visiblePart.lengthAxisFraction,
      scrolledFraction: getScrolledFraction(visiblePart, this.scrollablePart),
    };
    const hasChanged = (Object.keys(nextViewState) as (keyof TimelineViewState)[]).some(
      (key) => nextViewState[key] !== this.viewState[key],
    );
    if (!hasChanged) return;
    this.viewState = nextViewState;
    for (const listener of this.listeners) listener();
  }

  /**
   * Writes the zoom to the element and scrolls so that `keptAxisFraction` stands `atPx` from the left edge of the
   * visible part; without it, what stood at the left edge stays there.
   */
  private applyZoom(
    pxPerMinute: number | null,
    keptAxisFraction: KeptAxisFraction = { axisFraction: this.viewState.viewportStartAxisFraction, atPx: 0 },
  ): void {
    if (!this.scroller) return;
    // At (almost) “everything fits” the zoom lets go again, so the axis follows the window.
    const fittingPxPerMinute = this.getZoomRange().fitPxPerMinute * FIT_TOLERANCE_FACTOR;
    this.chosenPxPerMinute = pxPerMinute !== null && pxPerMinute > fittingPxPerMinute ? pxPerMinute : null;
    this.updateScrollablePart();
    this.scrollTo(
      findMiddleOfAllInSight(this.getOccupiedPart(), this.getShownAxisWidthPx(), this.getVisibleWidthPx()) ??
        keptAxisFraction,
    );
    this.publishViewState();
  }

  /**
   * Works out how far one can scroll at this zoom. Not while scrolling: what one has in sight must not be taken away
   * under the hand once the playhead is back among the files.
   */
  private updateScrollablePart(): void {
    this.scrollablePart = getScrollablePart(
      this.scrollablePart,
      this.getOccupiedPart(),
      this.getShownAxisWidthPx(),
      this.getVisibleWidthPx(),
    );
  }

  /** From the first to the last thing on the axis, with a playhead brought into view beyond them. */
  private getOccupiedPart(): AxisPart {
    const { startPlainDateTimeMs, endPlainDateTimeMs } = this.occupiedRange;
    const playheadPlainDateTimeMs = this.revealedPlayheadPlainDateTimeMs ?? startPlainDateTimeMs;
    const startAxisFraction = getAxisFraction(this.axisRange, Math.min(startPlainDateTimeMs, playheadPlainDateTimeMs));
    const endAxisFraction = getAxisFraction(this.axisRange, Math.max(endPlainDateTimeMs, playheadPlainDateTimeMs));
    return { startAxisFraction, lengthAxisFraction: endAxisFraction - startAxisFraction };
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
    const startAxisFraction = getViewportStartAxisFraction(
      axisFraction,
      atPx,
      axisWidthPx,
      visibleWidthPx,
      this.scrollablePart,
    );
    const lengthAxisFraction = axisWidthPx === 0 ? 1 : visibleWidthPx / axisWidthPx;
    const laidOutPart = getLaidOutPart(
      this.laidOutPart,
      { startAxisFraction, lengthAxisFraction },
      axisWidthPx,
      this.scrollablePart,
    );
    if (laidOutPart !== this.laidOutPart) this.writeLaidOutPart(laidOutPart);
    scroller.style.setProperty("--laid-out-width", `${laidOutPart.lengthAxisFraction * axisWidthPx}px`);
    scroller.scrollLeft = getScrollLeftPx(startAxisFraction, laidOutPart, axisWidthPx);
    this.lastProgrammaticScrollPosition = { scrollLeftPx: scroller.scrollLeft, startAxisFraction };
  }

  /** Has the track lanes hold a part of the axis. The variables inherit, so this costs the style of every item once. */
  private writeLaidOutPart(laidOutPart: AxisPart): void {
    this.laidOutPart = laidOutPart;
    const { style } = this.scroller!;
    style.setProperty("--laid-out-start-axis-fraction", formatPercent(laidOutPart.startAxisFraction));
    style.setProperty("--axis-per-laid-out-part", String(1 / laidOutPart.lengthAxisFraction));
  }

  /**
   * Follows the scrolling, and lays out the next part of the axis before it reaches the end of this one. Bound, as a
   * listener.
   */
  private onScroll = (): void => {
    const visiblePart = this.getVisiblePart();
    const laidOutPart = getLaidOutPart(this.laidOutPart, visiblePart, this.getShownAxisWidthPx(), this.scrollablePart);
    if (laidOutPart !== this.laidOutPart) this.scrollTo({ axisFraction: visiblePart.startAxisFraction, atPx: 0 });
    this.publishViewState();
  };

  /** The keyboard reaches every item on the axis, also one outside the part that is laid out. Bound, as a listener. */
  private onFocusIn = (event: FocusEvent): void => {
    if (event.target instanceof Element) this.revealUnlessLaidOut(event.target);
  };

  /**
   * Sideways travel and Shift scroll along the axis, as the browser does it; everything else zooms. Bound, as a
   * listener.
   */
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
