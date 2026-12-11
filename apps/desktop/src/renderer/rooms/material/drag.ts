/**
 * Dragging the chosen files of the room “Material” onto a device. A drag from the list carries its own type, so the
 * room can tell it from files dragged in from the system (`DropZone.tsx`).
 */
import type { DragEvent } from "react";

/** The type a drag of the chosen files carries. */
const CHOSEN_FILES_DRAG_TYPE = "application/x-feldspur-chosen";

/** Id of the element shown under the pointer while the chosen files are dragged (`SelectionBar`). */
export const DRAG_PICTURE_ID = "material-drag-picture";

/** Marks a drag as one of the chosen files and gives it its picture. Call it in `onDragStart` of a chosen row. */
export function startChosenDrag(event: DragEvent): void {
  event.dataTransfer.setData(CHOSEN_FILES_DRAG_TYPE, "chosen");
  event.dataTransfer.effectAllowed = "move";
  const picture = document.getElementById(DRAG_PICTURE_ID);
  if (picture) event.dataTransfer.setDragImage(picture, 0, 0);
}

/** Whether a drag carries the chosen files of the room. */
export const isChosenFilesDrag = (event: DragEvent) => event.dataTransfer.types.includes(CHOSEN_FILES_DRAG_TYPE);
