import { useEffect, useState, type PointerEvent, type RefObject } from "react";
import { getDroppedContextPosition } from "./contextPositions.ts";

/** Marks the row of a context item with its key, so drag and keyboard find the rows in the page. */
export const CONTEXT_KEY_ATTRIBUTE = "data-context-key";

/** A drag of a context item by its handle, while it lasts. */
interface ContextDrag {
  /** Key of the dragged item. */
  contextKey: string;
  /** The pointer that started the drag; others are ignored. */
  pointerId: number;
  /** Where the insertion line is drawn, in px from the top of the rows; `null` while the drop would change nothing. */
  dropMarkerTop: number | null;
}

/** What the handle of a context row needs: the pointer handlers of the drag. */
export interface ContextDragHandleProps {
  onPointerDown: (event: PointerEvent<HTMLElement>) => void;
  onPointerMove: (event: PointerEvent<HTMLElement>) => void;
  onPointerUp: (event: PointerEvent<HTMLElement>) => void;
  onPointerCancel: () => void;
  onLostPointerCapture: () => void;
}

/**
 * The gap under the pointer, from the rows' own layout: before the first row whose middle lies below the pointer, after
 * the last row otherwise.
 *
 * @param clientY Where the pointer is, in px from the top of the window.
 * @returns The gap (0 before the first row, n after the last of n) and where its line is drawn, in px from the top of
 *   `rowsElement`.
 */
function findDropSlot(rowsElement: HTMLElement, clientY: number): { dropSlotIndex: number; dropMarkerTop: number } {
  const rowsTop = rowsElement.getBoundingClientRect().top;
  const rowBoxes = [...rowsElement.querySelectorAll(`[${CONTEXT_KEY_ATTRIBUTE}]`)].map((row) =>
    row.getBoundingClientRect(),
  );
  const firstRowBelowIndex = rowBoxes.findIndex((rowBox) => clientY < rowBox.top + rowBox.height / 2);
  const dropSlotIndex = firstRowBelowIndex === -1 ? rowBoxes.length : firstRowBelowIndex;
  const slotEdge =
    dropSlotIndex === rowBoxes.length ? (rowBoxes.at(-1)?.bottom ?? rowsTop) : rowBoxes[dropSlotIndex]!.top;
  return { dropSlotIndex, dropMarkerTop: slotEdge - rowsTop };
}

/**
 * Cancels a drag on Esc, and lets nothing else in the page hear that Esc (capture, before the room's commands on it).
 *
 * @param isDragging Whether a drag lasts; the window is only listened to meanwhile.
 */
function useCancelOnEscape(isDragging: boolean, cancelDrag: () => void): void {
  // Syncs a key listener of the window with the drag.
  useEffect(() => {
    if (!isDragging) return;
    const cancelOnEscape = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      event.stopPropagation();
      event.preventDefault();
      cancelDrag();
    };
    window.addEventListener("keydown", cancelOnEscape, { capture: true });
    return () => window.removeEventListener("keydown", cancelOnEscape, { capture: true });
  }, [isDragging, cancelDrag]);
}

/**
 * Reordering the context items by dragging a row's handle (Modern Web Guidance, “drag-and-drop”): the pointer is
 * captured by the handle, the rows stay where they are and a line between two rows shows where the item would land,
 * found from the rows' own positions; letting go moves the item once, Esc cancels.
 *
 * @param rowsRef The element around the rows (it must be `position: relative`, the line is placed from its top).
 * @param contextKeys The keys of the context items in their order.
 * @param onMove Called once on a drop that changes the order, with the item's key and its new position (1 … n).
 * @returns `getHandleProps(contextKey)` for a row's handle, `draggedContextKey` (`null` outside a drag) and
 *   `dropMarkerTop` (px from the top of the rows, `null` for no line).
 */
export function useContextDrag(
  rowsRef: RefObject<HTMLDivElement | null>,
  contextKeys: readonly string[],
  onMove: (contextKey: string, contextPosition: number) => void,
) {
  const [contextDrag, setContextDrag] = useState<ContextDrag | null>(null);
  const [cancelDrag] = useState(() => () => setContextDrag(null));
  useCancelOnEscape(contextDrag !== null, cancelDrag);
  const getContextDropPosition = (drag: ContextDrag, dropSlotIndex: number) =>
    getDroppedContextPosition(contextKeys.indexOf(drag.contextKey), dropSlotIndex);
  const getHandleProps = (contextKey: string): ContextDragHandleProps => ({
    onPointerDown(event) {
      if (event.button !== 0) return;
      // No text selection and no focus change from the press.
      event.preventDefault();
      event.currentTarget.setPointerCapture(event.pointerId);
      setContextDrag({ contextKey, pointerId: event.pointerId, dropMarkerTop: null });
    },
    onPointerMove(event) {
      if (!contextDrag || event.pointerId !== contextDrag.pointerId || !rowsRef.current) return;
      const { dropSlotIndex, dropMarkerTop } = findDropSlot(rowsRef.current, event.clientY);
      const changesOrder = getContextDropPosition(contextDrag, dropSlotIndex) !== null;
      setContextDrag({ ...contextDrag, dropMarkerTop: changesOrder ? dropMarkerTop : null });
    },
    onPointerUp(event) {
      if (!contextDrag || event.pointerId !== contextDrag.pointerId || !rowsRef.current) return;
      // From where the pointer was let go: a quick drag may end there without a move having been drawn before.
      const { dropSlotIndex } = findDropSlot(rowsRef.current, event.clientY);
      const contextPosition = getContextDropPosition(contextDrag, dropSlotIndex);
      setContextDrag(null);
      if (contextPosition !== null) onMove(contextDrag.contextKey, contextPosition);
    },
    onPointerCancel: cancelDrag,
    onLostPointerCapture: cancelDrag,
  });
  return {
    getHandleProps,
    draggedContextKey: contextDrag?.contextKey ?? null,
    dropMarkerTop: contextDrag?.dropMarkerTop ?? null,
  };
}
