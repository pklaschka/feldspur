/**
 * Where a context item lands when it is moved in the list, with the keyboard or by dragging. Pure, tested in
 * `apps/desktop/test/renderer/rooms/transcription/room-transcription-context-positions.test.ts`.
 */

/** The directions a context item can be moved in with the keyboard, each with the step in positions. */
const CONTEXT_MOVE_DIRECTIONS = {
  /** Earlier in the session transcript: K 2 becomes K 1. */
  up: -1,
  /** Later in the session transcript. */
  down: 1,
} as const satisfies Record<string, 1 | -1>;

/** A direction to move a context item in: a key of `CONTEXT_MOVE_DIRECTIONS`. */
export type ContextMoveDirection = keyof typeof CONTEXT_MOVE_DIRECTIONS;

/**
 * The position a context item moves to with Alt + arrow.
 *
 * @param contextPosition Where it stands now (1 … n).
 * @param contextCount How many context items there are.
 * @returns The new position, or `null` at the end of the list in that direction.
 */
export function findMovedContextPosition(
  contextPosition: number,
  contextMoveDirection: ContextMoveDirection,
  contextCount: number,
): number | null {
  const movedContextPosition = contextPosition + CONTEXT_MOVE_DIRECTIONS[contextMoveDirection];
  return movedContextPosition >= 1 && movedContextPosition <= contextCount ? movedContextPosition : null;
}

/**
 * The position a dragged context item lands on.
 *
 * @param draggedIndex Where the item stands among the context items, from 0.
 * @param dropSlotIndex The gap it was dropped into: 0 before the first item, n after the last of n.
 * @returns The new position (1 … n), or `null` when the gap is one of the two beside the item itself.
 */
export function getDroppedContextPosition(draggedIndex: number, dropSlotIndex: number): number | null {
  if (dropSlotIndex === draggedIndex || dropSlotIndex === draggedIndex + 1) return null;
  return dropSlotIndex > draggedIndex ? dropSlotIndex : dropSlotIndex + 1;
}
