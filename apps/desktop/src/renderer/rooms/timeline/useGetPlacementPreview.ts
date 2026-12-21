import type { SessionView } from "../../../shared/api.ts";
import type { AxisRange } from "../../session/index.ts";
import {
  getJustSyncedPlacementPreview,
  getPendingAnchorPlacementPreview,
  type TrackPlacementPreview,
} from "./placementPreview.ts";
import { timeline } from "./store.ts";
import type { Track } from "./tracks.ts";

/**
 * What each track shows of a change to its device's clock: the anchor that is being set (`AnchorFlow` says it
 * through the room's store), else where the files of a clock that was just synced lay before, as the main process
 * answered the change (`SessionView.placementsBeforeChange`).
 *
 * @returns A function that gives a track its preview; `null` for the tracks that show none, which are nearly all.
 */
export function useGetPlacementPreview(sessionView: SessionView, axisRange: AxisRange) {
  const pendingAnchor = timeline.useValue((state) => state.pendingAnchor);
  const justSyncedDeviceIds = timeline.useValue((state) => state.justSyncedDeviceIds);
  const previousStartBySourceId = new Map(
    sessionView.placementsBeforeChange.map((placement) => [placement.sourceId, placement.startPlainDateTimeMs]),
  );
  return (track: Track): TrackPlacementPreview | null =>
    getPendingAnchorPlacementPreview(track, axisRange, pendingAnchor) ??
    getJustSyncedPlacementPreview(track, axisRange, justSyncedDeviceIds, previousStartBySourceId);
}
