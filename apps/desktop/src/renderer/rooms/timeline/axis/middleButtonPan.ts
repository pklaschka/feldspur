/**
 * Dragging the time axis with the middle mouse button, as in editors with a time axis: the view follows the pointer,
 * sideways in the scrolling element of the tracks and up and down in whatever scrolls around it (Zuri's test,
 * 20.12.2026). The left button stays with clicking and dragging items; the wheel stays with `TimelineViewport`.
 */

/** The middle mouse button in `PointerEvent.button`. */
const MIDDLE_BUTTON = 1;
/** The middle mouse button in the bit mask `PointerEvent.buttons`. */
const MIDDLE_BUTTON_FLAG = 4;

/**
 * Lets the middle mouse button drag the view of `scroller`: sideways in `scroller`, up and down in the element that
 * scrolls around it. While dragging, the pointer shows a grabbing hand (`data-panning` on `scroller`).
 *
 * @returns Lets go of the element again.
 */
export function attachMiddleButtonPan(scroller: HTMLElement): () => void {
  let lastPointer: { x: number; y: number } | null = null;
  let verticalScroller: Element | null = null;
  const onPointerDown = (event: PointerEvent) => {
    if (event.button !== MIDDLE_BUTTON) return;
    // Without this, Chromium starts its own scrolling with a round cursor, and Linux pastes the selection.
    event.preventDefault();
    lastPointer = { x: event.clientX, y: event.clientY };
    verticalScroller = findVerticalScroller(scroller);
    scroller.setPointerCapture(event.pointerId);
    scroller.dataset.panning = "";
  };
  const stopPanning = (pointerId: number) => {
    lastPointer = null;
    verticalScroller = null;
    if (scroller.hasPointerCapture(pointerId)) scroller.releasePointerCapture(pointerId);
    delete scroller.dataset.panning;
  };
  const onPointerMove = (event: PointerEvent) => {
    if (!lastPointer) return;
    // Let go while another button was held: that reports a move, not a `pointerup`.
    if ((event.buttons & MIDDLE_BUTTON_FLAG) === 0) {
      stopPanning(event.pointerId);
      return;
    }
    scroller.scrollLeft -= event.clientX - lastPointer.x;
    if (verticalScroller) verticalScroller.scrollTop -= event.clientY - lastPointer.y;
    lastPointer = { x: event.clientX, y: event.clientY };
  };
  const onPointerUp = (event: PointerEvent) => {
    if (lastPointer && event.button === MIDDLE_BUTTON) stopPanning(event.pointerId);
  };
  // The capture can go for other reasons (the window loses focus, the element leaves the page).
  const onLostPointerCapture = (event: PointerEvent) => {
    if (lastPointer) stopPanning(event.pointerId);
  };
  // The middle button's `mousedown` would still start Chromium's own scrolling after the pointer event.
  const preventAutoscroll = (event: MouseEvent) => {
    if (event.button === MIDDLE_BUTTON) event.preventDefault();
  };
  scroller.addEventListener("pointerdown", onPointerDown);
  scroller.addEventListener("pointermove", onPointerMove);
  scroller.addEventListener("pointerup", onPointerUp);
  scroller.addEventListener("pointercancel", onLostPointerCapture);
  scroller.addEventListener("lostpointercapture", onLostPointerCapture);
  scroller.addEventListener("mousedown", preventAutoscroll);
  return () => {
    scroller.removeEventListener("pointerdown", onPointerDown);
    scroller.removeEventListener("pointermove", onPointerMove);
    scroller.removeEventListener("pointerup", onPointerUp);
    scroller.removeEventListener("pointercancel", onLostPointerCapture);
    scroller.removeEventListener("lostpointercapture", onLostPointerCapture);
    scroller.removeEventListener("mousedown", preventAutoscroll);
  };
}

/** The nearest element around `element` that scrolls up and down, or the page's scrolling element. */
function findVerticalScroller(element: HTMLElement): Element {
  for (let parent = element.parentElement; parent; parent = parent.parentElement) {
    const { overflowY } = getComputedStyle(parent);
    if ((overflowY === "auto" || overflowY === "scroll") && parent.scrollHeight > parent.clientHeight) return parent;
  }
  return document.scrollingElement ?? document.documentElement;
}
