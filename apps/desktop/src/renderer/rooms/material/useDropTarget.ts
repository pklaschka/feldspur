/**
 * Makes an element of the room “Material” a place the chosen files can be dropped on: a device, or the zone for a
 * new one.
 */
import { useState, type DragEvent } from "react";
import { carriesChosen } from "./drag.ts";

/**
 * A place the chosen files can be dragged onto. Spread `element` on the element that is the place: it then takes the
 * drop and carries `data-over` while the files hover over it, so its styles can frame it. `over` says the same to
 * the component, so it can tell what letting go would do. Files dragged in from the system pass through to the room.
 *
 * @param options.disabled The place takes nothing, such as a device that already holds every chosen file.
 * @param options.onDrop Called when the chosen files are dropped here.
 */
export function useDropTarget(options: { disabled?: boolean; onDrop: () => void }) {
  const [over, setOver] = useState(false);
  const takes = (event: DragEvent) => !options.disabled && carriesChosen(event);
  const allow = (event: DragEvent) => {
    if (!takes(event)) return;
    event.preventDefault();
    event.dataTransfer.dropEffect = "move";
    setOver(true);
  };
  const element = {
    "data-over": over || undefined,
    onDragEnter: allow,
    onDragOver: allow,
    // Leaving for a child of the place is not leaving.
    onDragLeave: (event: DragEvent) => {
      if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setOver(false);
    },
    onDrop: (event: DragEvent) => {
      if (!takes(event)) return;
      event.preventDefault();
      setOver(false);
      options.onDrop();
    },
  };
  return { over, element };
}
