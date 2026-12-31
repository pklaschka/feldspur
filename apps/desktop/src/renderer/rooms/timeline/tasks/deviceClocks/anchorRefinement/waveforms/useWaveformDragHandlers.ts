import { toMilliseconds } from "@feldspur/core/time";
import { useState, type KeyboardEvent, type PointerEvent } from "react";
import { OWN_ARROW_KEYS_PROPS } from "../../../../../../commands/index.ts";

/** An arrow key moves the waveform by this fraction of what is visible: about two pixels. */
const KEY_STEP_VISIBLE_DURATION_FRACTION = 1 / 500;

/** But never by less than an anchor is stored in, or the key would seem to do nothing (`isWaveformMoved`). */
const SMALLEST_KEY_STEP_DURATION_MS = toMilliseconds({ milliseconds: 1 });

/** With Shift an arrow key goes this many times as far. */
const FAR_KEY_STEP_FACTOR = 10;

/**
 * Dragging the outline and moving it with the arrow keys. Dragging to the right brings an earlier point of the
 * recording under the middle line, so the offset falls; the keys move the waveform the way their arrows point.
 *
 * @returns The handlers for the element of the area.
 */
export function useWaveformDragHandlers(
  refinementOffsetMs: number,
  visibleDurationMs: number,
  onMove: (refinementOffsetMs: number) => void,
) {
  const [dragStart, setDragStart] = useState<{ clientX: number; refinementOffsetMs: number } | null>(null);
  return {
    onPointerDown: (event: PointerEvent<HTMLDivElement>) => {
      // Only the main button drags: after a right click the context menu may swallow the release, and the drag would
      // hang.
      if (event.button !== 0) return;
      event.currentTarget.setPointerCapture?.(event.pointerId);
      setDragStart({ clientX: event.clientX, refinementOffsetMs });
    },
    onPointerMove: (event: PointerEvent<HTMLDivElement>) => {
      if (!dragStart) return;
      const areaWidthPx = event.currentTarget.getBoundingClientRect().width || 1;
      const movedDurationMs = ((event.clientX - dragStart.clientX) / areaWidthPx) * visibleDurationMs;
      onMove(dragStart.refinementOffsetMs - movedDurationMs);
    },
    onPointerUp: () => setDragStart(null),
    onPointerCancel: () => setDragStart(null),
    onLostPointerCapture: () => setDragStart(null),
    // The arrow keys move the curve; the room's commands on them wait while the focus is here.
    ...OWN_ARROW_KEYS_PROPS,
    onKeyDown: (event: KeyboardEvent<HTMLDivElement>) => {
      if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
      event.preventDefault();
      const nearStepDurationMs = Math.max(
        SMALLEST_KEY_STEP_DURATION_MS,
        visibleDurationMs * KEY_STEP_VISIBLE_DURATION_FRACTION,
      );
      const stepDurationMs = nearStepDurationMs * (event.shiftKey ? FAR_KEY_STEP_FACTOR : 1);
      onMove(refinementOffsetMs + (event.key === "ArrowLeft" ? stepDurationMs : -stepDurationMs));
    },
  };
}
