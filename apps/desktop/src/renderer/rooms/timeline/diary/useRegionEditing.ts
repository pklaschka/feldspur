import { useRef, useState } from "react";
import {
  editRegionBox,
  isSameRegionBox,
  nudgeRegionBox,
  type RegionBox,
  type RegionEditMode,
  type RegionNudgeKey,
} from "./regionEdit.ts";

/** A point on the page as shown: fractions 0 … 1 of its width and height. */
export interface PagePoint {
  x: number;
  y: number;
}

/** The frame that is being dragged: which one, how, from where, and where it is now (all on the page as shown). */
interface DraggedRegion {
  regionKey: string;
  mode: RegionEditMode;
  startPoint: PagePoint;
  startBox: RegionBox;
  box: RegionBox;
}

/** What `useRegionEditing` gives the canvas of a scan page. */
export interface RegionEditing {
  /** Where a frame is drawn right now: while it is dragged or nudged, and until its saved form is back. */
  getShownBox: (regionKey: string, savedBox: RegionBox) => RegionBox;
  /** Whether a frame is being dragged with the pointer. */
  isDragging: boolean;
  startDrag: (regionKey: string, mode: RegionEditMode, startPoint: PagePoint, savedBox: RegionBox) => void;
  moveDrag: (point: PagePoint) => void;
  /** Ends the drag and saves the frame where it lies, unless it lies where it lay. */
  endDrag: () => void;
  cancelDrag: () => void;
  /** An arrow key on a frame: it moves or, with `isResizing`, changes its size; saved by `commitNudge`. */
  nudge: (regionKey: string, savedBox: RegionBox, key: RegionNudgeKey, isResizing: boolean) => void;
  /** The arrow key was let go: saves the frame where the key presses left it. */
  commitNudge: (regionKey: string, savedBox: RegionBox) => void;
}

/**
 * The editing of frames on a scan page with pointer and keyboard: while a frame is dragged or nudged it is drawn where
 * it goes, and it stays there until the saved form has come back, so it does not jump back for a moment. All boxes are
 * in the coordinates of the page as shown; the caller turns them into those of the file.
 *
 * @param onCommit Saves a frame at its new place; the frame is drawn there until the promise settles.
 */
export function useRegionEditing(
  onCommit: (regionKey: string, shownBox: RegionBox) => Promise<unknown>,
): RegionEditing {
  const [draggedRegion, setDraggedRegion] = useState<DraggedRegion | null>(null);
  // `serial` counts the changes: an older reply that comes back after a newer one does not clear the newer one.
  const [heldRegion, setHeldRegion] = useState<{ regionKey: string; box: RegionBox; serial: number } | null>(null);
  const serialRef = useRef(0);
  const hold = (regionKey: string, box: RegionBox) => {
    const serial = ++serialRef.current;
    setHeldRegion({ regionKey, box, serial });
    return serial;
  };
  const commit = (regionKey: string, savedBox: RegionBox, box: RegionBox) => {
    if (isSameRegionBox(savedBox, box)) return setHeldRegion(null);
    const serial = hold(regionKey, box);
    const release = () => setHeldRegion((held) => (held?.serial === serial ? null : held));
    void onCommit(regionKey, box).then(release, release);
  };
  const getShownBox = (regionKey: string, savedBox: RegionBox) => {
    if (draggedRegion?.regionKey === regionKey) return draggedRegion.box;
    return heldRegion?.regionKey === regionKey ? heldRegion.box : savedBox;
  };
  return {
    getShownBox,
    isDragging: draggedRegion !== null,
    startDrag: (regionKey, mode, startPoint, savedBox) => {
      const startBox = getShownBox(regionKey, savedBox);
      setDraggedRegion({ regionKey, mode, startPoint, startBox, box: startBox });
    },
    moveDrag: (point) => {
      if (!draggedRegion) return;
      const { mode, startBox, startPoint } = draggedRegion;
      setDraggedRegion({
        ...draggedRegion,
        box: editRegionBox(startBox, mode, point.x - startPoint.x, point.y - startPoint.y),
      });
    },
    endDrag: () => {
      if (!draggedRegion) return;
      commit(draggedRegion.regionKey, draggedRegion.startBox, draggedRegion.box);
      setDraggedRegion(null);
    },
    cancelDrag: () => setDraggedRegion(null),
    nudge: (regionKey, savedBox, key, isResizing) =>
      void hold(regionKey, nudgeRegionBox(getShownBox(regionKey, savedBox), key, isResizing)),
    commitNudge: (regionKey, savedBox) => {
      if (heldRegion?.regionKey === regionKey) commit(regionKey, savedBox, heldRegion.box);
    },
  };
}
