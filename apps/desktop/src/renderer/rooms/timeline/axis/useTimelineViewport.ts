import { useEffect, useState } from "react";
import { onPosition } from "../../../platform/index.ts";
import type { AxisRange } from "../../../session/index.ts";
import { TimelineViewport } from "./timelineViewport.ts";
import { timeline } from "../store.ts";

/**
 * The `TimelineViewport` (zoom and scroll position) of one session's axis: it opens where the room was left, follows
 * a changed axis, is remembered when the room is left, and keeps the playhead in sight while it moves (a typed time
 * or the playing must not leave it out of view).
 *
 * @param axisRange `null` while nothing in the session has a position: then there is no viewport yet. It comes into
 *   being as soon as the axis gets something (a diary entry without a scan got its time), and stays should the axis
 *   empty again.
 * @param occupiedRange From the first to the last thing on the axis (`useOccupiedRange`); `null` together with
 *   `axisRange`.
 * @returns `null` until the axis first has a range.
 */
export function useTimelineViewport(
  axisRange: AxisRange | null,
  occupiedRange: AxisRange | null,
): TimelineViewport | null {
  const [viewport, setViewport] = useState(
    () => axisRange && occupiedRange && createViewport(axisRange, occupiedRange),
  );
  if (axisRange && occupiedRange && !viewport) setViewport(createViewport(axisRange, occupiedRange));
  const startPlainDateTimeMs = axisRange?.startPlainDateTimeMs;
  const endPlainDateTimeMs = axisRange?.endPlainDateTimeMs;
  const occupiedStartPlainDateTimeMs = occupiedRange?.startPlainDateTimeMs;
  const occupiedEndPlainDateTimeMs = occupiedRange?.endPlainDateTimeMs;
  // Syncs the viewport (outside React, it owns zoom and scroll position) with the axis and what lies on it: a file
  // placed or removed widens or narrows both without losing where the researcher looks.
  useEffect(() => {
    if (!viewport || startPlainDateTimeMs === undefined || endPlainDateTimeMs === undefined) return;
    if (occupiedStartPlainDateTimeMs === undefined || occupiedEndPlainDateTimeMs === undefined) return;
    viewport.setAxisRange(
      { startPlainDateTimeMs, endPlainDateTimeMs },
      { startPlainDateTimeMs: occupiedStartPlainDateTimeMs, endPlainDateTimeMs: occupiedEndPlainDateTimeMs },
    );
  }, [viewport, startPlainDateTimeMs, endPlainDateTimeMs, occupiedStartPlainDateTimeMs, occupiedEndPlainDateTimeMs]);
  // Syncs the room's store with the viewport when the room is left: zoom and scroll position are remembered there, so
  // the room opens where it was left.
  useEffect(() => {
    if (!viewport) return;
    return () => timeline.send({ type: "rememberViewport", rememberedViewport: viewport.getRememberedViewport() });
  }, [viewport]);
  // Syncs the scroll position with the playhead: a listener on the position of the player scrolls it into view while it
  // moves (a typed time or playing must not leave it out of sight).
  useEffect(() => {
    if (!viewport) return;
    return onPosition((positionPlainDateTimeMs) => {
      if (positionPlainDateTimeMs !== null) viewport.followPlayhead(positionPlainDateTimeMs);
    });
  }, [viewport]);
  return viewport;
}

/** A viewport for an axis, opening where the room was left last. */
function createViewport(axisRange: AxisRange, occupiedRange: AxisRange) {
  return new TimelineViewport(axisRange, occupiedRange, timeline.get().rememberedViewport ?? undefined);
}
