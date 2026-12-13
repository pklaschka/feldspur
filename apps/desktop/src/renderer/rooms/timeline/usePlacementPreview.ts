import type { SessionView } from "../../../shared/api.ts";
import type { AxisRange } from "./axis.ts";
import { getJustSyncedPreview, getPendingAnchorPreview, type TrackPlacementPreview } from "./placementPreview.ts";
import { timeline } from "./store.ts";
import type { Track } from "./tracks.ts";
import { usePreviousPlacements } from "./usePreviousPlacements.ts";

/**
 * What each track shows of a change to its device's clock: the anchor that is being set (`AnchorFlow` says it
 * through the room's store), else where the files of a clock that was just synced lay before.
 *
 * @returns A function that gives a track its preview; `null` for the tracks that show none, which are nearly all.
 */
export function usePlacementPreview(view: SessionView, range: AxisRange) {
  const pendingAnchor = timeline.useValue((state) => state.pendingAnchor);
  const justSyncedDeviceIds = timeline.useValue((state) => state.justSyncedDeviceIds);
  const previousStartByRowId = usePreviousPlacements(view.rows);
  return (track: Track): TrackPlacementPreview | null =>
    getPendingAnchorPreview(track, range, pendingAnchor) ??
    getJustSyncedPreview(track, range, justSyncedDeviceIds, previousStartByRowId);
}
