import { useSyncExternalStore } from "react";
import { getPlainDateTimeMsAtAxisFraction, getTickPlainDateTimeMsList, type AxisRange } from "../../session/index.ts";
import { getDrawnTickBlocks, getTickBlockRange, type TickBlocks } from "./axis.ts";
import type { TimelineViewport } from "./timelineViewport.ts";

/** Until the viewport is measured, no time is drawn. */
const NO_TICKS: TickBlocks = { firstBlockIndex: 0, lastBlockIndex: 0 };

/**
 * The times the ruler draws: those in sight and some beside them, so their number does not grow with the length of the
 * axis. Of zooming and scrolling, React hears only when the step between two times or the drawn blocks change; the rest
 * is one CSS variable on the scrolling element.
 *
 * @returns The times as `PlainDateTimeMs`.
 */
export function useDrawnTicks(axisRange: AxisRange, viewport: TimelineViewport): number[] {
  const tickStepDurationMs = useSyncExternalStore(viewport.subscribe, () => viewport.getSnapshot().tickStepDurationMs);
  const firstBlockIndex = useSyncExternalStore(
    viewport.subscribe,
    () => getTickBlocksInSight(axisRange, viewport).firstBlockIndex,
  );
  const lastBlockIndex = useSyncExternalStore(
    viewport.subscribe,
    () => getTickBlocksInSight(axisRange, viewport).lastBlockIndex,
  );
  if (tickStepDurationMs === 0) return [];
  const drawnRange = getTickBlockRange(axisRange, { firstBlockIndex, lastBlockIndex }, tickStepDurationMs);
  return getTickPlainDateTimeMsList(drawnRange, tickStepDurationMs);
}

function getTickBlocksInSight(axisRange: AxisRange, viewport: TimelineViewport): TickBlocks {
  const { tickStepDurationMs, viewportStartAxisFraction, viewportLengthAxisFraction } = viewport.getSnapshot();
  if (tickStepDurationMs === 0) return NO_TICKS;
  const visibleRange = {
    startPlainDateTimeMs: getPlainDateTimeMsAtAxisFraction(axisRange, viewportStartAxisFraction),
    endPlainDateTimeMs: getPlainDateTimeMsAtAxisFraction(
      axisRange,
      viewportStartAxisFraction + viewportLengthAxisFraction,
    ),
  };
  return getDrawnTickBlocks(visibleRange, tickStepDurationMs);
}
