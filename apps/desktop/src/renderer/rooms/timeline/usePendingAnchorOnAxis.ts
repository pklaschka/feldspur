import { useEffect } from "react";
import type { AnchorPoint } from "./anchorPoints.ts";
import { timeline } from "./store.ts";

/**
 * Lets the time axis show the anchor that is being set: the two points as marks on their tracks and, once
 * the offset follows, where the device's files would move (`useGetPlacementPreview`). The axis is no child of the
 * flow, so the room's store carries it; ending the flow clears it.
 *
 * @param trueTimePoint The second point once it was shown in a recording; `null` before that and for a typed time.
 * @param anchorOffsetMs How far the device's clock would be off; `null` until the second point or the time is given.
 */
export function usePendingAnchorOnAxis(
  deviceClockPoint: AnchorPoint,
  trueTimePoint: AnchorPoint | null,
  anchorOffsetMs: number | null,
): void {
  const sourceId = deviceClockPoint.row.id;
  const { atMediaMs } = deviceClockPoint;
  const trueTimeOriginId = trueTimePoint?.row.id ?? null;
  const trueTimeAtMediaMs = trueTimePoint?.atMediaMs ?? 0;
  useEffect(() => {
    timeline.send({
      type: "showPendingAnchor",
      pendingAnchor: {
        deviceClockPoint: { sourceId, atMediaMs },
        trueTimePoint: trueTimeOriginId === null ? null : { sourceId: trueTimeOriginId, atMediaMs: trueTimeAtMediaMs },
        anchorOffsetMs,
      },
    });
  }, [sourceId, atMediaMs, trueTimeOriginId, trueTimeAtMediaMs, anchorOffsetMs]);
}
