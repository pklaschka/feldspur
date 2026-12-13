/**
 * Room “Zeitachse” (timeline): everything the session holds on one axis of time, a track per device. Stage 4 of the
 * implementation plan (#251) builds it up: the axis itself here, then playback, episodes, the work area with the
 * clocks and the sidebar of a file. What the old UI did well here in the small is listed in
 * `docs/redesign/bestandsliste.md`.
 */
import { useSuspenseQuery } from "@tanstack/react-query";
import { useEffect, useId, useState } from "react";
import type { SessionView } from "../../../shared/api.ts";
import { getSessionViewQuery, usePlatform } from "../../platform/index.ts";
import { getAxisRange, getContentRange, type AxisRange } from "./axis.ts";
import { createAxisView } from "./axisView.ts";
import { DayStrip } from "./DayStrip.tsx";
import { EmptyTimelineMessage } from "./EmptyTimelineMessage.tsx";
import { timeline } from "./store.ts";
import { Toolbar } from "./Toolbar.tsx";
import { TrackList } from "./TrackList.tsx";
import { getTracks } from "./tracks.ts";
import styles from "./Room.module.css";

/**
 * The room “Zeitachse” of a session: at the top a strip with the whole day and a frame around the part one sees,
 * below it a bar with the zoom, and then the time axis itself, with a ruler of times and one track per device
 * (`TrackList`). A session in which nothing has a position yet says so and leads back to “Material”. Reads the session's
 * view itself; the route has loaded it.
 */
export function TimelineRoom({ sessionId }: { sessionId: string }) {
  const platform = usePlatform();
  const { data: view } = useSuspenseQuery(getSessionViewQuery(platform, sessionId));
  const range = getAxisRange(view);
  if (!range) return <EmptyTimelineMessage sessionId={sessionId} hasFiles={view.rows.length > 0} />;
  // A new session starts with its own zoom and scroll position.
  return <TimeAxis key={sessionId} view={view} range={range} />;
}

/** The time axis of a session with something on it: day strip, bar and tracks, sharing one zoom and scroll position. */
function TimeAxis({ view, range }: { view: SessionView; range: AxisRange }) {
  const [axisView] = useState(() => createAxisView(range, timeline.get().rememberedAxisView ?? undefined));
  const { startPlainDateTimeMs, endPlainDateTimeMs } = range;
  useEffect(
    () => axisView.setRange({ startPlainDateTimeMs, endPlainDateTimeMs }),
    [axisView, startPlainDateTimeMs, endPlainDateTimeMs],
  );
  // Leaving the room keeps where the axis stood; coming back opens it there.
  useEffect(
    () => () => timeline.send({ type: "rememberAxisView", rememberedAxisView: axisView.getRememberedAxisView() }),
    [axisView],
  );
  const tracks = getTracks(view, range);
  const trackListId = useId();
  return (
    <div className={styles.room}>
      <DayStrip
        tracks={tracks}
        range={range}
        contentRange={getContentRange(view) ?? range}
        axisView={axisView}
        trackListId={trackListId}
      />
      <div className={styles.column}>
        <Toolbar axisView={axisView} />
        <TrackList id={trackListId} tracks={tracks} range={range} axisView={axisView} />
      </div>
    </div>
  );
}
