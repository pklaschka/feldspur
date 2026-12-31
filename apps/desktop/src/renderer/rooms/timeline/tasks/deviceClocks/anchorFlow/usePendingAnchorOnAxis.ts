import { useEffect } from "react";
import { timeline } from "../../../store.ts";
import type { AnchorPoint } from "../../../model/index.ts";

/**
 * Lets the time axis show the anchor that is being set: the two points as marks on their tracks and, once
 * the offset follows, where the device's files would move (`useGetPlacementPreview`). The axis is no child of the
 * flow, so the room's store carries it; ending the flow clears it.
 *
 * @param referencePoint The second point once it was shown in a recording; `null` before that and for a typed time.
 * @param anchorOffsetMs How far the device's clock would be off; `null` until the second point or the time is given.
 */
export function usePendingAnchorOnAxis(
  deviceClockPoint: AnchorPoint,
  referencePoint: AnchorPoint | null,
  anchorOffsetMs: number | null,
): void {
  const sourceId = deviceClockPoint.source.id;
  const { atMediaMs } = deviceClockPoint;
  const referenceSourceId = referencePoint?.source.id ?? null;
  const referenceAtMediaMs = referencePoint?.atMediaMs ?? 0;
  // Syncs the anchor drawn on the axis (the room's store) with the points chosen so far.
  useEffect(() => {
    timeline.send({
      type: "showPendingAnchor",
      pendingAnchor: {
        deviceClockPoint: { sourceId, atMediaMs },
        referencePoint:
          referenceSourceId === null ? null : { sourceId: referenceSourceId, atMediaMs: referenceAtMediaMs },
        anchorOffsetMs,
      },
    });
  }, [sourceId, atMediaMs, referenceSourceId, referenceAtMediaMs, anchorOffsetMs]);
}
