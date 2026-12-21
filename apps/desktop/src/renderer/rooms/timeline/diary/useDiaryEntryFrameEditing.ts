import { useRef, useState } from "react";
import {
  editDiaryEntryFrameBox,
  isSameDiaryEntryFrameBox,
  nudgeDiaryEntryFrameBox,
  type DiaryEntryFrameBox,
  type DiaryEntryFrameEditMode,
  type DiaryEntryFrameNudgeKey,
} from "./diaryEntryFrameEdit.ts";

/** A point on the page as shown: fractions 0 … 1 of its width and height. */
export interface ScanPagePoint {
  x: number;
  y: number;
}

/** The frame that is being dragged: which one, how, from where, and where it is now (all on the page as shown). */
interface DraggedDiaryEntryFrame {
  frameKey: string;
  mode: DiaryEntryFrameEditMode;
  startPoint: ScanPagePoint;
  startBox: DiaryEntryFrameBox;
  box: DiaryEntryFrameBox;
}

/** What `useDiaryEntryFrameEditing` gives the canvas of a scan page. */
export interface DiaryEntryFrameEditing {
  /** Where a frame is drawn right now: while it is dragged or nudged, and until its saved form is back. */
  getCurrentShownDiaryEntryFrameBox: (frameKey: string, savedBox: DiaryEntryFrameBox) => DiaryEntryFrameBox;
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
  /** An arrow key on a frame: it moves or, with `isResizing`, changes its size; saved by `commitNudge`. */
  nudge: (frameKey: string, savedBox: DiaryEntryFrameBox, key: DiaryEntryFrameNudgeKey, isResizing: boolean) => void;
  /** The arrow key was let go: saves the frame where the key presses left it. */
  commitNudge: (frameKey: string, savedBox: DiaryEntryFrameBox) => void;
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
    startDrag: (frameKey, mode, startPoint, savedBox) => {
      const startBox = getCurrentShownDiaryEntryFrameBox(frameKey, savedBox);
      setDraggedFrame({ frameKey, mode, startPoint, startBox, box: startBox });
    },
    moveDrag: (point) => {
      if (!draggedFrame) return;
      const { mode, startBox, startPoint } = draggedFrame;
      setDraggedFrame({
        ...draggedFrame,
        box: editDiaryEntryFrameBox(startBox, mode, point.x - startPoint.x, point.y - startPoint.y),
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
