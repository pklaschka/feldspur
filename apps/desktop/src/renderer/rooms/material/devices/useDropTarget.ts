/**
 * Makes an element of the room “Material” a place the chosen files can be dropped on: a device, or the zone for a
 * new one.
 */
import { useState, type DragEvent } from "react";
import { canDropYet, endChosenDrag, isChosenFilesDrag, updateHasPointerMovedAway } from "../drag.ts";
import { material } from "../store.ts";

/**
 * A place the chosen files can be dragged onto. Spread `targetProps` on the element that is the place: it then takes the
 * drop and carries `data-over` while the files hover over it, so its styles can frame it. `isOver` says the same to
 * the component, so it can tell what letting go would do. Nothing can be dropped before the pointer has moved a little
 * (`canDropYet`). Files dragged in from the system pass through to the room.
 *
 * @param options.disabled The place takes nothing, such as a device that already holds every chosen file.
 * @param options.onDrop Called when the chosen files are dropped here.
 */
export function useDropTarget(options: { disabled?: boolean; onDrop: () => void }) {
  const [isOver, setIsOver] = useState(false);
  const isDraggingChosen = material.useValue((state) => state.isDraggingChosen);
  // A drag given up with Esc ends without leaving the place.
  if (isOver && !isDraggingChosen) setIsOver(false);
  const acceptsDrag = (event: DragEvent) => !options.disabled && isChosenFilesDrag(event) && canDropYet();
  const allowDrop = (event: DragEvent) => {
    updateHasPointerMovedAway(event);
    if (!acceptsDrag(event)) return;
    event.preventDefault();
    event.dataTransfer.dropEffect = "move";
    setIsOver(true);
  };
  const targetProps = {
    "data-over": isOver || undefined,
    onDragEnter: allowDrop,
    onDragOver: allowDrop,
    // Leaving for a child of the place is not leaving.
    onDragLeave: (event: DragEvent) => {
      if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setIsOver(false);
    },
    onDrop: (event: DragEvent) => {
      updateHasPointerMovedAway(event);
      if (!acceptsDrag(event)) return;
      event.preventDefault();
      setIsOver(false);
      endChosenDrag();
      options.onDrop();
    },
  };
  return { isOver, targetProps };
}
