/**
 * Dragging the chosen files of the room “Material” onto a device. A drag from the list carries its own type, so the
 * room can tell it from files dragged in from the system (`DropZone.tsx`).
 */
import { useEffect, type DragEvent } from "react";
import { material } from "./store.ts";

/** A running drag of the chosen files, with where things were as it began. */
interface ChosenDrag {
  /** The pointer in the window. */
  startXPx: number;
  startYPx: number;
  /** Whether the pointer has moved far enough to drop the files (`MIN_DROP_DISTANCE_PX`); stays so once it has. */
  hasPointerMovedAway: boolean;
  /** The area the list scrolls in, and how far it was scrolled; `null` if the list is too short to scroll. */
  scrollAtStart: { scrollArea: Element; scrollTopPx: number } | null;
}

/** The type a drag of the chosen files carries. */
const CHOSEN_FILES_DRAG_TYPE = "application/x-feldspur-chosen";

/** Events that only come while nothing is dragged: the browser holds those of the pointer back during a drag. */
const POINTER_EVENTS_OUTSIDE_DRAG = ["pointermove", "pointerdown"] as const;

/** Id of the element shown under the pointer while the chosen files are dragged (`SelectionBar`). */
export const DRAG_PICTURE_ID = "material-drag-picture";

/** Marks the sheet of a device (`DeviceCard`), so that a drag finds the one it began in. */
export const DEVICE_CARD_MARK = { "data-device-card": "" } as const;
const DEVICE_CARD_SELECTOR = "[data-device-card]";

/**
 * How far the pointer has to move before the dragged files can be dropped. The devices fold as the drag begins, and
 * another one can come to be under a pointer that is still where it took the file.
 */
const MIN_DROP_DISTANCE_PX = 24;

/**
 * How far from the upper and lower edge of its device the pointer is kept while the devices fold: about the middle of
 * a folded one, so that some of the devices above and below it are in sight (`holdDeviceUnderPointer`).
 */
const MAX_POINTER_DISTANCE_FROM_DEVICE_EDGE_PX = 120;

/** The drag of the chosen files that runs; `null` while nothing is dragged. */
let chosenDrag: ChosenDrag | null = null;

/**
 * Ends the drag of the chosen files when the browser never says so: a row that leaves the document while it is dragged
 * gets no `dragend`, and the devices would stay folded and out of reach. The room calls it once.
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
  chosenDrag = {
    startXPx: event.clientX,
    startYPx: event.clientY,
    hasPointerMovedAway: false,
    // Before the devices fold their files: the list gets shorter then, and the browser moves it.
    scrollAtStart: scrollArea && { scrollArea, scrollTopPx: scrollArea.scrollTop },
  };
  const device = event.currentTarget.closest(DEVICE_CARD_SELECTOR);
  material.send({ type: "setDraggingChosen", isDragging: true });
  if (device) void holdDeviceUnderPointer(device, chosenDrag);
}

/**
 * Tells the room that the drag of the chosen files is over, and scrolls the list back to where it was as the drag began
 * once the devices have unfolded their files. Call it in `onDragEnd` of the row and on a drop: a row that moves to
 * another device with the drop is recreated and never gets its own `dragend`.
 */
export function endChosenDrag(): void {
  material.send({ type: "setDraggingChosen", isDragging: false });
  const scrollAtStart = chosenDrag?.scrollAtStart;
  chosenDrag = null;
  if (scrollAtStart) void holdScrollUntilUnfolded(scrollAtStart.scrollArea, scrollAtStart.scrollTopPx);
}

/** Whether a drag carries the chosen files of the room. */
export function isChosenFilesDrag(event: DragEvent) {
  return event.dataTransfer.types.includes(CHOSEN_FILES_DRAG_TYPE);
}

/**
 * Remembers once the pointer has been far enough from where it took the dragged files (`MIN_DROP_DISTANCE_PX`). Call it
 * with every event of the drag, also over a place that takes no files, before asking `canDropYet`.
 */
export function updateHasPointerMovedAway(event: DragEvent): void {
  if (!chosenDrag) return;
  const distancePx = Math.hypot(event.clientX - chosenDrag.startXPx, event.clientY - chosenDrag.startYPx);
  if (distancePx >= MIN_DROP_DISTANCE_PX) chosenDrag.hasPointerMovedAway = true;
}

/** Whether the dragged files can be dropped yet: not before the pointer has moved away (`updateHasPointerMovedAway`). */
export function canDropYet(): boolean {
  return chosenDrag?.hasPointerMovedAway ?? true;
}

/** The area an element scrolls in: the closest one around it that is taller inside than outside. */
function findScrollArea(element: Element): Element | null {
  for (let area = element.parentElement; area; area = area.parentElement) {
    if (area.scrollHeight > area.clientHeight && /auto|scroll/.test(getComputedStyle(area).overflowY)) return area;
  }
  return null;
}

/**
 * While the devices fold, scrolls the list so that the device the drag began in stays under the pointer, and with it
 * the ones next to it in sight. Near the ends of the list that is not always possible; then another device gets there.
 */
async function holdDeviceUnderPointer(device: Element, drag: ChosenDrag): Promise<void> {
  const scrollArea = drag.scrollAtStart?.scrollArea;
  if (!scrollArea) return;
  do {
    await new Promise(requestAnimationFrame);
    if (chosenDrag !== drag) return;
    const { top, bottom, height } = device.getBoundingClientRect();
    const distanceFromEdgePx = Math.min(MAX_POINTER_DISTANCE_FROM_DEVICE_EDGE_PX, height / 2);
    const missingAbovePointerPx = Math.max(0, top + distanceFromEdgePx - drag.startYPx);
    const missingBelowPointerPx = Math.max(0, drag.startYPx - (bottom - distanceFromEdgePx));
    scrollArea.scrollTop += missingAbovePointerPx - missingBelowPointerPx;
  } while (scrollArea.getAnimations({ subtree: true }).some(isHeightTransition));
}

/**
 * Holds the list at a scroll position until the devices have unfolded; before that it is too short to reach it. A new
 * drag ends this: from then on the list follows that one (`holdDeviceUnderPointer`).
 */
async function holdScrollUntilUnfolded(scrollArea: Element, scrollTopPx: number): Promise<void> {
  do {
    await new Promise(requestAnimationFrame);
    if (chosenDrag) return;
    scrollArea.scrollTop = scrollTopPx;
  } while (scrollArea.getAnimations({ subtree: true }).some(isHeightTransition));
}

/** Whether an animation is one that changes a height, such as a device folding or unfolding its files. */
function isHeightTransition(animation: Animation) {
  // The styles say `block-size`; the browser reports the side it stands for.
  return animation instanceof CSSTransition && animation.transitionProperty === "height";
}
