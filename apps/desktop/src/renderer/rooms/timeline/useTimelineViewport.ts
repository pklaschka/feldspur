import { useEffect, useState } from "react";
import { onPosition } from "../../platform/index.ts";
import { getAxisFraction, type AxisRange } from "./axis.ts";
import { TimelineViewport } from "./timelineViewport.ts";
import { timeline } from "./store.ts";

/**
 * The `TimelineViewport` (zoom and scroll position) of one session's axis: it opens where the room was left, follows
 * a changed axisRange, is remembered when the room is left, and keeps the playhead in sight while it moves (a typed time
 * or the playing must not leave it out of view).
 */
export function useTimelineViewport(axisRange: AxisRange): TimelineViewport {
  const [viewport] = useState(() => new TimelineViewport(axisRange, timeline.get().rememberedViewport ?? undefined));
  const { startPlainDateTimeMs, endPlainDateTimeMs } = axisRange;
  useEffect(
    () => viewport.setAxisRange({ startPlainDateTimeMs, endPlainDateTimeMs }),
    [viewport, startPlainDateTimeMs, endPlainDateTimeMs],
  );
  useEffect(
    () => () => timeline.send({ type: "rememberViewport", rememberedViewport: viewport.getRememberedViewport() }),
    [viewport],
  );
  useEffect(
    () =>
      onPosition((positionPlainDateTimeMs) => {
        if (positionPlainDateTimeMs === null) return;
        viewport.revealAxisFraction(
          getAxisFraction({ startPlainDateTimeMs, endPlainDateTimeMs }, positionPlainDateTimeMs),
        );
      }),
    [viewport, startPlainDateTimeMs, endPlainDateTimeMs],
  );
  return viewport;
}
