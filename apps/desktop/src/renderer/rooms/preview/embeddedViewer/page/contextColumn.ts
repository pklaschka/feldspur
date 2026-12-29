/**
 * The column “Kontext” of the viewer, as the room and the page speak of it: the room opens and closes it, and is told
 * when that happened in the frame. The viewer keeps its state at `#app[data-context]`.
 */
import type { ViewerHandle } from "@feldspur/media/viewer-runtime";
import type { SendToRoom } from "./viewerPage.ts";

/** Tells the room when the column opens or closes in the frame. */
export function reportContextColumn(frameDocument: Document, sendToRoom: SendToRoom): void {
  const appElement = frameDocument.getElementById("app");
  if (!appElement) return;
  let isShowing = isContextShown(appElement);
  new MutationObserver(() => {
    const isNowShowing = isContextShown(appElement);
    if (isNowShowing === isShowing) return;
    isShowing = isNowShowing;
    sendToRoom({ type: "contextShown", isShowing });
  }).observe(appElement, { attributes: true, attributeFilter: ["data-context"] });
}

/**
 * Opens or closes the column for the room. The viewer moves the focus into the column it opens, as someone opening it
 * by hand wants. Here the room brings back what was open before: the focus stays where it is (the current line, or
 * outside the frame).
 */
export function showContextColumn(frameDocument: Document, viewerHandle: ViewerHandle, isShowing: boolean): void {
  if (isShowing === isContextShown(frameDocument.getElementById("app"))) return;
  const focusedElement = frameDocument.activeElement;
  viewerHandle.toggleContext(isShowing);
  if (!isShowing || frameDocument.activeElement === focusedElement) return;
  if (isHTMLElement(focusedElement) && focusedElement !== frameDocument.body)
    focusedElement.focus({ preventScroll: true });
  else if (isHTMLElement(frameDocument.activeElement)) frameDocument.activeElement.blur();
}

function isContextShown(appElement: HTMLElement | null) {
  return appElement?.dataset.context === "open";
}

/**
 * Whether this is an element that can hold the focus. Asked by what it can do, not with `instanceof`: the element is of
 * the frame's document, whose `HTMLElement` is another than this script's wherever the two documents differ.
 */
function isHTMLElement(element: Element | null): element is HTMLElement {
  return element !== null && "focus" in element && "blur" in element;
}
