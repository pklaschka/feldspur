import type { SessionView } from "../../../../../shared/api/index.ts";
import {
  getJustSyncedPlacementPreview,
  getPendingAnchorPlacementPreview,
  type TrackPlacementPreview,
} from "./placementPreview.ts";
import { timeline } from "../../store.ts";
import type { AxisRange } from "../../../../model/index.ts";
import type { Track } from "../../model/index.ts";

/**
 * What each track shows of a change to its device's clock: the anchor that is being set (`AnchorFlow` says it
 * through the room's store), else where the files of a clock that was just synced lay before, as the main process
 * answered the change (`SessionView.placementsBeforeChange`).
 *
 * @param axisRange `null` while nothing in the session has a position; then no track shows any.
 * @returns A function that gives a track its preview; `null` for the tracks that show none, which are nearly all.
 */
export function useGetPlacementPreview(sessionView: SessionView, axisRange: AxisRange | null) {
  const pendingAnchor = timeline.useValue((state) => state.pendingAnchor);
  const justSyncedDeviceIds = timeline.useValue((state) => state.justSyncedDeviceIds);
  const previousStartBySourceId = new Map(
    sessionView.placementsBeforeChange.map((placement) => [placement.sourceId, placement.startPlainDateTimeMs]),
  );
  return (track: Track): TrackPlacementPreview | null => {
    if (!axisRange) return null;
    const pendingAnchorPreview = getPendingAnchorPlacementPreview(track, axisRange, pendingAnchor);
    if (pendingAnchorPreview) return pendingAnchorPreview;
    return getJustSyncedPlacementPreview(track, axisRange, justSyncedDeviceIds, previousStartBySourceId);
  };
}
