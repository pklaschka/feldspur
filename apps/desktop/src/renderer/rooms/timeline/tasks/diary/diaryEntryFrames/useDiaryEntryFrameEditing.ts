import { useRef, useState } from "react";
import type { DiaryEntryFrameBox, DiaryEntryFrameEditMode } from "../../../../../model/index.ts";
import type { DiaryEntryFrameOutlinesEditing } from "../../../../../session/index.ts";
import { editDiaryEntryFrameBox, isSameDiaryEntryFrameBox, nudgeDiaryEntryFrameBox } from "../../../model/index.ts";

/** A point on the page as shown: fractions 0 … 1 of its width and height. */
export interface ScanPagePoint {
  x: number;
  y: number;
}

/** What `useDiaryEntryFrameEditing` gives the canvas of a scan page. */
export interface DiaryEntryFrameEditing extends Omit<DiaryEntryFrameOutlinesEditing, "removeDiaryEntryFrame"> {
  /** Whether a frame is being dragged with the pointer. */
  isDragging: boolean;
  startDrag: (
    frameKey: string,
    mode: DiaryEntryFrameEditMode,
    startPoint: ScanPagePoint,
    savedBox: DiaryEntryFrameBox,
  ) => void;
  moveDrag: (point: ScanPagePoint) => void;
  /** Ends the drag and saves the frame where it lies, unless it lies where it lay. */
  endDrag: () => void;
  cancelDrag: () => void;
}

/** The frame that is being dragged: which one, how, from where, and where it is now (all on the page as shown). */
interface DraggedDiaryEntryFrame {
  frameKey: string;
  editMode: DiaryEntryFrameEditMode;
  startPoint: ScanPagePoint;
  startBox: DiaryEntryFrameBox;
  box: DiaryEntryFrameBox;
}

/**
 * The editing of frames on a scan page with pointer and keyboard: while a frame is dragged or nudged it is drawn where
 * it goes, and it stays there until the saved form has come back, so it does not jump back for a moment. All boxes are
 * in the coordinates of the page as shown; the caller turns them into those of the file.
 *
 * @param onCommit Saves a frame at its new place; the frame is drawn there until the promise settles.
 */
export function useDiaryEntryFrameEditing(
  onCommit: (frameKey: string, shownDiaryEntryFrameBox: DiaryEntryFrameBox) => Promise<unknown>,
): DiaryEntryFrameEditing {
  const [draggedFrame, setDraggedFrame] = useState<DraggedDiaryEntryFrame | null>(null);
  // `serial` counts the changes: an older reply that comes back after a newer one does not clear the newer one.
  const [heldFrame, setHeldFrame] = useState<{ frameKey: string; box: DiaryEntryFrameBox; serial: number } | null>(
    null,
  );
  const serialRef = useRef(0);
  const hold = (frameKey: string, box: DiaryEntryFrameBox) => {
    const serial = ++serialRef.current;
    setHeldFrame({ frameKey, box, serial });
    return serial;
  };
  const commit = (frameKey: string, savedBox: DiaryEntryFrameBox, box: DiaryEntryFrameBox) => {
    if (isSameDiaryEntryFrameBox(savedBox, box)) return setHeldFrame(null);
    const serial = hold(frameKey, box);
    const release = () => setHeldFrame((held) => (held?.serial === serial ? null : held));
    void onCommit(frameKey, box).then(release, release);
  };
  const getCurrentShownDiaryEntryFrameBox = (frameKey: string, savedBox: DiaryEntryFrameBox) => {
    if (draggedFrame?.frameKey === frameKey) return draggedFrame.box;
    return heldFrame?.frameKey === frameKey ? heldFrame.box : savedBox;
  };
  return {
    getCurrentShownDiaryEntryFrameBox,
    isDragging: draggedFrame !== null,
    startDrag: (frameKey, editMode, startPoint, savedBox) => {
      const startBox = getCurrentShownDiaryEntryFrameBox(frameKey, savedBox);
      setDraggedFrame({ frameKey, editMode, startPoint, startBox, box: startBox });
    },
    moveDrag: (point) => {
      if (!draggedFrame) return;
      const { editMode, startBox, startPoint } = draggedFrame;
      setDraggedFrame({
        ...draggedFrame,
        box: editDiaryEntryFrameBox(startBox, editMode, point.x - startPoint.x, point.y - startPoint.y),
      });
    },
    endDrag: () => {
      if (!draggedFrame) return;
      commit(draggedFrame.frameKey, draggedFrame.startBox, draggedFrame.box);
      setDraggedFrame(null);
    },
    cancelDrag: () => setDraggedFrame(null),
    nudge: (frameKey, savedBox, key, isResizing) =>
      void hold(
        frameKey,
        nudgeDiaryEntryFrameBox(getCurrentShownDiaryEntryFrameBox(frameKey, savedBox), key, isResizing),
      ),
    commitNudge: (frameKey, savedBox) => {
      if (heldFrame?.frameKey === frameKey) commit(frameKey, savedBox, heldFrame.box);
    },
  };
}
