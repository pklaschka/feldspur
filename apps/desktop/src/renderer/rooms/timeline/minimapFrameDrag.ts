/** Dragging the frame on the minimap (`MinimapFrame`) with the pointer, which scrolls the tracks. */
import type { PointerEvent } from "react";
import type { TimelineViewport } from "./timelineViewport.ts";

/**
 * Drags the frame from a press on the line: on the frame it moves from where it was grabbed, beside it the frame's
 * middle jumps there first. The drag ends when the line loses the pointer.
 */
export function startMinimapFrameDrag(event: PointerEvent<HTMLDivElement>, viewport: TimelineViewport) {
  const { viewportStartAxisFraction, viewportLengthAxisFraction } = viewport.getViewState();
  const pointerAxisFraction = getPointerAxisFraction(event.nativeEvent, event.currentTarget);
  const isOnFrame =
    pointerAxisFraction >= viewportStartAxisFraction &&
    pointerAxisFraction <= viewportStartAxisFraction + viewportLengthAxisFraction;
  // A click beside the frame brings its middle there; from then on it is dragged like the frame itself.
  const grabbedAtAxisFraction = isOnFrame
    ? pointerAxisFraction - viewportStartAxisFraction
    : viewportLengthAxisFraction / 2;
  const minimapLine = event.currentTarget;
  const dragTo = (movedEvent: globalThis.PointerEvent) =>
    viewport.scrollToAxisFraction(getPointerAxisFraction(movedEvent, minimapLine) - grabbedAtAxisFraction);
  dragTo(event.nativeEvent);
  minimapLine.setPointerCapture(event.pointerId);
  const dragAbortController = new AbortController();
  minimapLine.addEventListener("pointermove", dragTo, { signal: dragAbortController.signal });
  // The capture is lost after `pointerup` and after `pointercancel` alike (or when the browser takes it away), so
  // the drag ends in every case.
  minimapLine.addEventListener("lostpointercapture", () => dragAbortController.abort(), {
    signal: dragAbortController.signal,
  });
}

/** The fraction of the minimap's line that lies under the pointer. */
function getPointerAxisFraction(event: globalThis.PointerEvent, minimapLine: HTMLElement): number {
  const minimapLineBox = minimapLine.getBoundingClientRect();
  return minimapLineBox.width === 0 ? 0 : (event.clientX - minimapLineBox.left) / minimapLineBox.width;
}
