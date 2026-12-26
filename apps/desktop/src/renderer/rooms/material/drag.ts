/**
 * Dragging the chosen files of the room “Material” onto a device. A drag from the list carries its own type, so the
 * room can tell it from files dragged in from the system (`DropZone.tsx`).
 */
import type { DragEvent } from "react";
import { material } from "./store.ts";

/** The type a drag of the chosen files carries. */
const CHOSEN_FILES_DRAG_TYPE = "application/x-feldspur-chosen";

/** Id of the element shown under the pointer while the chosen files are dragged (`SelectionBar`). */
export const DRAG_PICTURE_ID = "material-drag-picture";

/**
 * Marks a drag as one of the chosen files, gives it its picture and tells the room that it runs. Call it in
 * `onDragStart` of a row, once the row is among the chosen files.
 */
export function startChosenDrag(event: DragEvent): void {
  event.dataTransfer.setData(CHOSEN_FILES_DRAG_TYPE, "chosen");
  event.dataTransfer.effectAllowed = "move";
  const picture = document.getElementById(DRAG_PICTURE_ID);
  if (picture) event.dataTransfer.setDragImage(picture, 0, 0);
  material.send({ type: "setDraggingChosen", isDragging: true });
}

/**
 * Tells the room that the drag of the chosen files is over. Call it in `onDragEnd` of the row and on a drop: a row
 * that moves to another device with the drop is drawn anew and never hears its own `dragend`.
 */
export function endChosenDrag(): void {
  material.send({ type: "setDraggingChosen", isDragging: false });
}

/** Whether a drag carries the chosen files of the room. */
export function isChosenFilesDrag(event: DragEvent) {
  return event.dataTransfer.types.includes(CHOSEN_FILES_DRAG_TYPE);
}
