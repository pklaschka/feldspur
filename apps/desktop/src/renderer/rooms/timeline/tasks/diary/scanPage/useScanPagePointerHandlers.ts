import type { RotationDegrees } from "@feldspur/core/model";
import { type PointerEvent, useState } from "react";
import { DIARY_ENTRY_FRAME_EDIT_ATTRIBUTE, DIARY_ENTRY_FRAME_KEY_ATTRIBUTE } from "../../../../../session/index.ts";
import {
  type DiaryEntryFrameBox,
  type DiaryEntryFrameEditMode,
  type DiaryEntryFrameOnScanPage,
  findDiaryEntryFrameByKey,
  getDiaryEntryFrameKey,
  getFileDiaryEntryFrameBox,
  getShownDiaryEntryFrameBox,
} from "../../../../../model/index.ts";
import type { DiaryEntryFrameEditing, ScanPagePoint } from "../diaryEntryFrames/index.ts";
import { getDiaryEntryFrameBoxBetween, isDiaryEntryFrameBoxLargeEnough } from "../../../model/index.ts";

/** What `useScanPagePointerHandlers` needs to know of the scan page shown. */
interface ScanPagePointerOptions {
  /** The frames on the scan page (`getDiaryEntryFramesOnScanPage`). */
  frames: readonly DiaryEntryFrameOnScanPage[];
  rotationDegrees: RotationDegrees;
  /** Moving and resizing frames (`useDiaryEntryFrameEditing`): a press on a flag or handle starts a drag there. */
  editing: DiaryEntryFrameEditing;
  onSelectDiaryEntry: (diaryEntryId: string) => void;
  /** A frame was drawn where none was: in the coordinates of the file. */
  onDrawDiaryEntryFrame: (fileDiaryEntryFrameBox: DiaryEntryFrameBox) => void;
}

/** The pointer handlers for the element of the page as shown, on which the frames are placed. */
interface ScanPagePointerHandlers {
  onPointerDown: (event: PointerEvent<HTMLDivElement>) => void;
  onPointerMove: (event: PointerEvent<HTMLDivElement>) => void;
  onPointerUp: () => void;
  onPointerCancel: () => void;
}

/**
 * The pointer on a scan page: dragging where no frame is draws a new one; a click without dragging selects the frame
 * under the pointer (of nested frames the inner one); a press on a frame's flag or handle selects its entry and moves or
 * resizes the frame (`DIARY_ENTRY_FRAME_EDIT_ATTRIBUTE`).
 *
 * @returns `pointerHandlers` for the element of the page as shown, and `drawnBox`, the frame being drawn on the page as
 *   shown (`null` while none is).
 */
export function useScanPagePointerHandlers(options: ScanPagePointerOptions) {
  const { frames, rotationDegrees, editing } = options;
  /** The two corners of the frame being drawn with the pointer; `null` while none is. */
  const [drawnCorners, setDrawnCorners] = useState<{ start: ScanPagePoint; end: ScanPagePoint } | null>(null);
  const drawnBox = drawnCorners && getDiaryEntryFrameBoxBetween(drawnCorners.start, drawnCorners.end);
  /** A click without dragging: selects the smallest frame under the pointer (of nested frames the inner one). */
  const selectDiaryEntryFrameAt = (point: ScanPagePoint) => {
    const hitFrame = frames
      .map((frame) => ({ frame, box: getShownDiaryEntryFrameBox(frame.frame, rotationDegrees) }))
      .filter(
        ({ box }) =>
          point.x >= box.x && point.x <= box.x + box.width && point.y >= box.y && point.y <= box.y + box.height,
      )
      .toSorted((a, b) => a.box.width * a.box.height - b.box.width * b.box.height)[0];
    if (hitFrame) options.onSelectDiaryEntry(hitFrame.frame.diaryEntry.id);
  };
  const pointerHandlers: ScanPagePointerHandlers = {
    onPointerDown: (event) => {
      if (event.button !== 0) return;
      const point = getScanPagePoint(event);
      const editElement = (event.target as Element).closest(`[${DIARY_ENTRY_FRAME_EDIT_ATTRIBUTE}]`);
      const editedFrame = findDiaryEntryFrameByKey(frames, editElement?.getAttribute(DIARY_ENTRY_FRAME_KEY_ATTRIBUTE));
      event.currentTarget.setPointerCapture?.(event.pointerId);
      if (editElement && editedFrame) {
        // Grabbed at its flag or a handle: its entry is selected with that (the click itself goes to the page).
        options.onSelectDiaryEntry(editedFrame.diaryEntry.id);
        const editMode = editElement.getAttribute(DIARY_ENTRY_FRAME_EDIT_ATTRIBUTE) as DiaryEntryFrameEditMode;
        const savedBox = getShownDiaryEntryFrameBox(editedFrame.frame, rotationDegrees);
        editing.startDrag(getDiaryEntryFrameKey(editedFrame), editMode, point, savedBox);
        return;
      }
      setDrawnCorners({ start: point, end: point });
    },
    onPointerMove: (event) => {
      if (editing.isDragging) editing.moveDrag(getScanPagePoint(event));
      else if (drawnCorners) setDrawnCorners({ ...drawnCorners, end: getScanPagePoint(event) });
    },
    onPointerUp: () => {
      if (editing.isDragging) return editing.endDrag();
      if (!drawnCorners || !drawnBox) return;
      if (isDiaryEntryFrameBoxLargeEnough(drawnBox))
        options.onDrawDiaryEntryFrame(getFileDiaryEntryFrameBox(drawnBox, rotationDegrees));
      else selectDiaryEntryFrameAt(drawnCorners.start);
      setDrawnCorners(null);
    },
    onPointerCancel: () => {
      editing.cancelDrag();
      setDrawnCorners(null);
    },
  };
  return { pointerHandlers, drawnBox };
}

/** Where the pointer is on the page as shown, as fractions of its width and height. */
function getScanPagePoint(event: PointerEvent<HTMLElement>): ScanPagePoint {
  const scanPageBounds = event.currentTarget.getBoundingClientRect();
  return {
    x: (event.clientX - scanPageBounds.left) / Math.max(1, scanPageBounds.width),
    y: (event.clientY - scanPageBounds.top) / Math.max(1, scanPageBounds.height),
  };
}
