import { useEffect, useState } from "react";
import { onPosition } from "../../platform/index.ts";
import { getAxisFraction, type AxisRange } from "./axis.ts";
import { createAxisView, type AxisView } from "./axisView.ts";
import { timeline } from "./store.ts";

/**
 * The control of zoom and scroll position for one session's axis (`axisView.ts`): it opens where the room was left,
 * follows a changed range, is remembered when the room is left, and keeps the playhead in sight while it moves (a
 * typed time or the playing must not leave it out of view).
 */
export function useAxisView(range: AxisRange): AxisView {
  const [axisView] = useState(() => createAxisView(range, timeline.get().rememberedAxisView ?? undefined));
  const { startPlainDateTimeMs, endPlainDateTimeMs } = range;
  useEffect(
    () => axisView.setRange({ startPlainDateTimeMs, endPlainDateTimeMs }),
    [axisView, startPlainDateTimeMs, endPlainDateTimeMs],
  );
  useEffect(
    () => () => timeline.send({ type: "rememberAxisView", rememberedAxisView: axisView.getRememberedAxisView() }),
    [axisView],
  );
  useEffect(
    () =>
      onPosition((positionPlainDateTimeMs) => {
        if (positionPlainDateTimeMs === null) return;
        axisView.revealAxisFraction(
          getAxisFraction({ startPlainDateTimeMs, endPlainDateTimeMs }, positionPlainDateTimeMs),
        );
      }),
    [axisView, startPlainDateTimeMs, endPlainDateTimeMs],
  );
  return axisView;
}
