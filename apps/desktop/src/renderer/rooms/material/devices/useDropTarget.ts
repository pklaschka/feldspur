/**
 * Makes an element of the room “Material” a place the chosen files can be dropped on: a device, or the zone for a
 * new one.
 */
import { useState, type DragEvent } from "react";
import { canDropYet, endChosenDrag, isChosenFilesDrag, updateHasPointerMovedAway } from "../drag.ts";
import { material } from "../store.ts";

/**
 * Makes an element a drop target for the chosen files. Spread `targetProps` on it. While the files are over it, it has
 * the attribute `data-over` for styling, and `isOver` is true so that the component can say what dropping them does. A
 * drop only counts once the pointer has moved a little (`canDropYet`). Files dragged in from outside the app are
 * ignored here; the room handles them.
 *
 * @param options.disabled Accepts no drop, for example because the device already holds every chosen file.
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
