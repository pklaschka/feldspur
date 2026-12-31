/**
 * Where a context item of the room “Transkription” lands when it is moved in the list
 * (`apps/desktop/src/renderer/rooms/transcription/list/sections/contextPositions.ts`).
 */
import { describe, expect, it } from "vite-plus/test";
import {
  findMovedContextPosition,
  getDroppedContextPosition,
} from "../../../../src/renderer/rooms/transcription/list/sections/contextPositions.ts";

describe("moving a context item in the list of the room “Transkription”", () => {
  it.each`
    contextPosition | contextMoveDirection | contextCount | movedContextPosition
    ${2}            | ${"up"}              | ${2}         | ${1}
    ${1}            | ${"down"}            | ${2}         | ${2}
    ${1}            | ${"up"}              | ${2}         | ${null}
    ${2}            | ${"down"}            | ${2}         | ${null}
  `(
    "moves position $contextPosition $contextMoveDirection to $movedContextPosition",
    ({ contextPosition, contextMoveDirection, contextCount, movedContextPosition }) => {
      expect(findMovedContextPosition(contextPosition, contextMoveDirection, contextCount)).toBe(movedContextPosition);
    },
  );

  it.each`
    draggedIndex | dropSlotIndex | droppedPosition
    ${0}         | ${0}          | ${null}
    ${0}         | ${1}          | ${null}
    ${0}         | ${2}          | ${2}
    ${0}         | ${3}          | ${3}
    ${2}         | ${0}          | ${1}
    ${2}         | ${1}          | ${2}
    ${2}         | ${3}          | ${null}
  `(
    "drops the item at index $draggedIndex into gap $dropSlotIndex at position $droppedPosition",
    ({ draggedIndex, dropSlotIndex, droppedPosition }) => {
      expect(getDroppedContextPosition(draggedIndex, dropSlotIndex)).toBe(droppedPosition);
    },
  );
});
