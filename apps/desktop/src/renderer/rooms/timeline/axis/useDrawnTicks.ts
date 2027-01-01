import { useSyncExternalStore } from "react";
import type { PlainDateTimeMs } from "@feldspur/core/time";
import {
  getDrawnTickBlocks,
  getRulerTicks,
  getTickBlockRange,
  type TickBlocks,
  type TickStep,
} from "../model/index.ts";
import type { TimelineViewport } from "./timelineViewport.ts";
import { type AxisRange, getPlainDateTimeMsAtAxisFraction } from "../../../model/index.ts";

/** Until the viewport is measured, no tick is drawn. */
const NO_TICKS: TickBlocks = { firstBlockIndex: 0, lastBlockIndex: 0 };

/**
 * The ticks the ruler draws: those in sight and some beside them, so their number does not grow with the length of the
 * axis. Of zooming and scrolling, React is told only when the step between two ticks or the drawn blocks change; the
 * rest is one CSS variable on the scrolling element.
 *
 * @returns The ticks and the step between them; without a step until the viewport is measured.
 */
export function useDrawnTicks(
  axisRange: AxisRange,
  viewport: TimelineViewport,
): { ticks: PlainDateTimeMs[]; tickStep: TickStep | null } {
  const tickStep = useSyncExternalStore(viewport.subscribe, () => viewport.getViewState().tickStep);
  const firstBlockIndex = useSyncExternalStore(
    viewport.subscribe,
    () => getTickBlocksInSight(axisRange, viewport).firstBlockIndex,
  );
  const lastBlockIndex = useSyncExternalStore(
    viewport.subscribe,
    () => getTickBlocksInSight(axisRange, viewport).lastBlockIndex,
  );
  if (!tickStep) return { ticks: [], tickStep };
  const drawnRange = getTickBlockRange(axisRange, { firstBlockIndex, lastBlockIndex }, tickStep);
  return { ticks: getRulerTicks(drawnRange, tickStep), tickStep };
}

function getTickBlocksInSight(axisRange: AxisRange, viewport: TimelineViewport): TickBlocks {
  const { tickStep, viewportStartAxisFraction, viewportLengthAxisFraction } = viewport.getViewState();
  if (!tickStep) return NO_TICKS;
  const visibleRange = {
    startPlainDateTimeMs: getPlainDateTimeMsAtAxisFraction(axisRange, viewportStartAxisFraction),
    endPlainDateTimeMs: getPlainDateTimeMsAtAxisFraction(
      axisRange,
      viewportStartAxisFraction + viewportLengthAxisFraction,
    ),
  };
  return getDrawnTickBlocks(visibleRange, tickStep);
}
