/**
 * Dragging the chosen files of the room “Material” onto a device. A drag from the list carries its own type, so the
 * room can tell it from files dragged in from the system (`DropZone.tsx`).
 */
import { useEffect, type DragEvent } from "react";
import { material } from "./store.ts";

/** The current drag of the chosen files, with the state at its start. */
interface ChosenDrag {
  /** Position of the pointer in the window. */
  startXPx: number;
  startYPx: number;
  /** Whether the pointer has moved far enough for a drop (`MIN_DROP_DISTANCE_PX`). Stays true even if it moves back. */
  hasPointerMovedAway: boolean;
  /** The scroll container of the list and its scroll position; `null` if the list is too short to scroll. */
  scrollAtStart: { scrollArea: Element; scrollTopPx: number } | null;
}

/** The type a drag of the chosen files carries. */
const CHOSEN_FILES_DRAG_TYPE = "application/x-feldspur-chosen";

/** Events that only come while nothing is dragged: the browser holds those of the pointer back during a drag. */
const POINTER_EVENTS_OUTSIDE_DRAG = ["pointermove", "pointerdown"] as const;

/** Id of the element shown under the pointer while the chosen files are dragged (`SelectionBar`). */
export const DRAG_PICTURE_ID = "material-drag-picture";

/** Marks the element of a device (`DeviceCard`), so that a drag can find the device it started in. */
export const DEVICE_CARD_MARK = { "data-device-card": "" } as const;
const DEVICE_CARD_SELECTOR = "[data-device-card]";

/**
 * How far the pointer has to move before the files can be dropped. The devices fold when a drag starts, so a different
 * device may end up under the pointer although it has not moved.
 */
const MIN_DROP_DISTANCE_PX = 24;

/**
 * How far the pointer is kept from the top and bottom edge of its device while the devices fold
 * (`holdDeviceUnderPointer`). This is about half the height of a folded device, so that the devices above and below it
 * are visible too.
 */
const MAX_POINTER_DISTANCE_FROM_DEVICE_EDGE_PX = 120;

/** The current drag of the chosen files; `null` while nothing is dragged. */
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
 * Records whether the pointer has moved far enough from where the drag started (`MIN_DROP_DISTANCE_PX`). Call it with
 * every drag event, also over elements that accept no drop, before calling `canDropYet`.
 */
export function updateHasPointerMovedAway(event: DragEvent): void {
  if (!chosenDrag) return;
  const distancePx = Math.hypot(event.clientX - chosenDrag.startXPx, event.clientY - chosenDrag.startYPx);
  if (distancePx >= MIN_DROP_DISTANCE_PX) chosenDrag.hasPointerMovedAway = true;
}

/** Whether the pointer has moved far enough for a drop (`updateHasPointerMovedAway`). */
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
 * While the devices fold, scrolls the list so that the device the drag started in stays under the pointer, with its
 * neighbours visible. Near the ends of the list this is not always possible; a different device may then end up under
 * the pointer.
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
 * Keeps setting the scroll position until the devices have unfolded, because the list is too short to reach it before.
 * Stops when a new drag starts, as `holdDeviceUnderPointer` then controls the scrolling.
 */
async function holdScrollUntilUnfolded(scrollArea: Element, scrollTopPx: number): Promise<void> {
  do {
    await new Promise(requestAnimationFrame);
    if (chosenDrag) return;
    scrollArea.scrollTop = scrollTopPx;
  } while (scrollArea.getAnimations({ subtree: true }).some(isHeightTransition));
}

/** Whether an animation is a height transition, such as that of a folding device. */
function isHeightTransition(animation: Animation) {
  // The styles say `block-size`; the browser reports the side it stands for.
  return animation instanceof CSSTransition && animation.transitionProperty === "height";
}
