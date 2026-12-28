/**
 * Where the pointer was last seen in the window, kept from the moment the app loads: for what must know it without
 * waiting for the next move, such as the magnifier (`Magnifier.tsx`), which appears under the pointer as it is switched
 * on.
 */

/** A spot in the window, in CSS pixels from its top left corner, as a pointer event names it. */
export interface PointerClientPoint {
  clientX: number;
  clientY: number;
}

let lastPointerClientPoint: PointerClientPoint | null = null;

// Tests of code without a page load this module as well.
if (typeof document !== "undefined") {
  // Before anything on the page hears the event, so whoever asks in its own handler gets this very move.
  const listenerOptions = { capture: true, passive: true };
  document.addEventListener("pointermove", setLastPointerClientPoint, listenerOptions);
  document.addEventListener("pointerdown", setLastPointerClientPoint, listenerOptions);
  document.addEventListener("pointerout", forgetPointerOutsideWindow, listenerOptions);
}

/**
 * Where the pointer was last seen in the window, whether or not it has moved since.
 *
 * @returns `null` while the pointer has not been in the window yet or has left it.
 */
export function getLastPointerClientPoint(): PointerClientPoint | null {
  return lastPointerClientPoint;
}

function setLastPointerClientPoint(event: PointerEvent): void {
  lastPointerClientPoint = { clientX: event.clientX, clientY: event.clientY };
}

/** A pointer that goes to no other element of the page has left the window. */
function forgetPointerOutsideWindow(event: PointerEvent): void {
  if (event.relatedTarget === null) lastPointerClientPoint = null;
}
