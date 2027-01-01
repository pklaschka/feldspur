import type { SessionView } from "../../../../../shared/api/index.ts";
import { useGetPlacementPreview } from "../placementPreview/index.ts";
import type { AxisRange } from "../../../../model/index.ts";
import { getOccupiedRange, type Track } from "../../model/index.ts";

/**
 * From when to when there is something on the axis right now, which is how far one can scroll (`TimelineViewport`): see
 * `getOccupiedRange`, with the outlines the tracks show at the moment (`useGetPlacementPreview`).
 *
 * @param axisRange `null` while nothing in the session has a position; then the result is `null`, too.
 */
export function useOccupiedRange(
  sessionView: SessionView,
  axisRange: AxisRange | null,
  tracks: readonly Track[],
): AxisRange | null {
  const getPlacementPreview = useGetPlacementPreview(sessionView, axisRange);
  if (!axisRange) return null;
  const ghosts = tracks.flatMap((track) => getPlacementPreview(track)?.ghosts ?? []);
  return getOccupiedRange(sessionView, axisRange, ghosts);
}
