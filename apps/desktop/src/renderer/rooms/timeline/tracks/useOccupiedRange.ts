import type { SessionView } from "../../../../shared/api.ts";
import {
  clampToRange,
  getContentRange,
  getPlainDateTimeMsAtAxisFraction,
  type AxisRange,
} from "../../../session/index.ts";
import type { TrackItemGhost } from "../placementPreview/placementPreview.ts";
import type { Track } from "./tracks.ts";
import { useGetPlacementPreview } from "../placementPreview/useGetPlacementPreview.ts";

/**
 * From when to when something stands on the axis right now, which is how far one can scroll (`TimelineViewport`): see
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

/**
 * From when to when something stands on the axis: the session's content (`getContentRange`), the episodes, whose
 * boundaries can be moved past it, and the outlines of files that would move or just did. Cut to the axis.
 */
export function getOccupiedRange(
  sessionView: Pick<SessionView, "session" | "sources" | "diaryEntries" | "episodes">,
  axisRange: AxisRange,
  ghosts: readonly TrackItemGhost[],
): AxisRange {
  const occupiedPlainDateTimeMsList = [
    getContentRange(sessionView) ?? axisRange,
    ...(sessionView.episodes ?? []),
    ...ghosts.map((ghost) => toGhostRange(ghost, axisRange)),
  ].flatMap(({ startPlainDateTimeMs, endPlainDateTimeMs }) => [startPlainDateTimeMs, endPlainDateTimeMs]);
  let startPlainDateTimeMs = Infinity;
  let endPlainDateTimeMs = -Infinity;
  for (const occupiedPlainDateTimeMs of occupiedPlainDateTimeMsList) {
    startPlainDateTimeMs = Math.min(startPlainDateTimeMs, occupiedPlainDateTimeMs);
    endPlainDateTimeMs = Math.max(endPlainDateTimeMs, occupiedPlainDateTimeMs);
  }
  return {
    startPlainDateTimeMs: clampToRange(axisRange, startPlainDateTimeMs),
    endPlainDateTimeMs: clampToRange(axisRange, endPlainDateTimeMs),
  };
}

function toGhostRange({ startAxisFraction, lengthAxisFraction }: TrackItemGhost, axisRange: AxisRange): AxisRange {
  return {
    startPlainDateTimeMs: getPlainDateTimeMsAtAxisFraction(axisRange, startAxisFraction),
    endPlainDateTimeMs: getPlainDateTimeMsAtAxisFraction(axisRange, startAxisFraction + (lengthAxisFraction ?? 0)),
  };
}
