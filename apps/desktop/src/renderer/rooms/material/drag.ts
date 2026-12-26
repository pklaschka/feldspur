/**
 * Dragging the chosen files of the room “Material” onto a device. A drag from the list carries its own type, so the
 * room can tell it from files dragged in from the system (`DropZone.tsx`).
 */
import { useEffect, type DragEvent } from "react";
import { material } from "./store.ts";

/** The type a drag of the chosen files carries. */
const CHOSEN_FILES_DRAG_TYPE = "application/x-feldspur-chosen";

/** Events that only come while nothing is dragged: the browser holds those of the pointer back during a drag. */
const POINTER_EVENTS_OUTSIDE_DRAG = ["pointermove", "pointerdown"] as const;

/** Id of the element shown under the pointer while the chosen files are dragged (`SelectionBar`). */
export const DRAG_PICTURE_ID = "material-drag-picture";

/** How far the list was scrolled as the drag began; `null` while nothing is dragged. */
let scrollAtDragStart: { scrollArea: Element; scrollTopPx: number } | null = null;

/**
 * Ends the drag of the chosen files when the browser never says so: a row that leaves the document while it is dragged
 * hears no `dragend`, and the devices would stay folded and out of reach. The room calls it once.
 */
export function useEndLostDrag(): void {
  const isDraggingChosen = material.useValue((state) => state.isDraggingChosen);
  // Syncs listeners on the window with a drag running: the first event of the pointer says that it is over.
  useEffect(() => {
    if (!isDraggingChosen) return;
    for (const eventType of POINTER_EVENTS_OUTSIDE_DRAG) window.addEventListener(eventType, endChosenDrag);
    return () => {
      for (const eventType of POINTER_EVENTS_OUTSIDE_DRAG) window.removeEventListener(eventType, endChosenDrag);
    };
  }, [isDraggingChosen]);
}

/**
 * Marks a drag as one of the chosen files, gives it its picture and tells the room that it runs. Call it in
 * `onDragStart` of a row, once the row is among the chosen files.
 */
export function startChosenDrag(event: DragEvent): void {
  event.dataTransfer.setData(CHOSEN_FILES_DRAG_TYPE, "chosen");
  event.dataTransfer.effectAllowed = "move";
  const picture = document.getElementById(DRAG_PICTURE_ID);
  if (picture) event.dataTransfer.setDragImage(picture, 0, 0);
  const scrollArea = findScrollArea(event.currentTarget);
  // Before the devices fold their files: the list gets shorter then, and the browser moves it.
  scrollAtDragStart = scrollArea && { scrollArea, scrollTopPx: scrollArea.scrollTop };
  material.send({ type: "setDraggingChosen", isDragging: true });
}

/**
 * Tells the room that the drag of the chosen files is over, and scrolls the list back to where it was as the drag began
 * once the devices have unfolded their files. Call it in `onDragEnd` of the row and on a drop: a row
 * that moves to another device with the drop is drawn anew and never hears its own `dragend`.
 */
export function endChosenDrag(): void {
  material.send({ type: "setDraggingChosen", isDragging: false });
  if (scrollAtDragStart) void holdScrollUntilUnfolded(scrollAtDragStart.scrollArea, scrollAtDragStart.scrollTopPx);
  scrollAtDragStart = null;
}

/** Whether a drag carries the chosen files of the room. */
export function isChosenFilesDrag(event: DragEvent) {
  return event.dataTransfer.types.includes(CHOSEN_FILES_DRAG_TYPE);
}

/** The area an element scrolls in: the closest one around it that is taller inside than outside. */
function findScrollArea(element: Element): Element | null {
  for (let area = element.parentElement; area; area = area.parentElement) {
    if (area.scrollHeight > area.clientHeight && /auto|scroll/.test(getComputedStyle(area).overflowY)) return area;
  }
  return null;
}

/** Holds the list at a scroll position until the devices have unfolded; before that it is too short to reach it. */
async function holdScrollUntilUnfolded(scrollArea: Element, scrollTopPx: number): Promise<void> {
  do {
    await new Promise(requestAnimationFrame);
    scrollArea.scrollTop = scrollTopPx;
  } while (scrollArea.getAnimations({ subtree: true }).some(isUnfolding));
}

/** Whether an animation is one that changes a height, such as a device unfolding its files. */
function isUnfolding(animation: Animation) {
  // The styles say `block-size`; the browser reports the side it stands for.
  return animation instanceof CSSTransition && animation.transitionProperty === "height";
}
