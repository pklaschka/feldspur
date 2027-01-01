import type { SessionView } from "../../../../../shared/api/index.ts";
import {
  type AxisRange,
  clampToRange,
  getContentRange,
  getPlainDateTimeMsAtAxisFraction,
} from "../../../../model/index.ts";
import type { TrackItemGhost } from "./placementPreview.ts";

/**
 * From when to when there is something on the axis: the session's content (`getContentRange`), the episodes, whose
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
