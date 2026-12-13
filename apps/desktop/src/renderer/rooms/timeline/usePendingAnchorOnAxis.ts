import { useEffect } from "react";
import type { AnchorPoint } from "./anchorPoints.ts";
import { timeline } from "./store.ts";

/**
 * Lets the time axis show the anchor that is being set: the first point as a mark on the device's track and, once
 * the offset follows, where the device's files would move (`usePlacementPreview`). The axis is no child of the
 * flow, so the room's store carries it; ending the flow clears it.
 *
 * @param anchorOffsetMs How far the device's clock would be off; `null` until the second point or the time is given.
 */
export function usePendingAnchorOnAxis(deviceClockPoint: AnchorPoint, anchorOffsetMs: number | null): void {
  const sourceId = deviceClockPoint.row.id;
  const { atMediaMs } = deviceClockPoint;
  useEffect(() => {
    timeline.send({
      type: "showPendingAnchor",
      pendingAnchor: { deviceClockPoint: { sourceId, atMediaMs }, anchorOffsetMs },
    });
  }, [sourceId, atMediaMs, anchorOffsetMs]);
}
