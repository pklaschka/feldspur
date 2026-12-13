/**
 * Room “Zeitachse” (timeline): everything the session holds on one axis of time, a track per device. Stage 4 of the
 * implementation plan (#251) builds it up: the axis itself here, then playback, episodes, the work area with the
 * clocks and the sidebar of a file. What the old UI did well here in the small is listed in
 * `docs/redesign/bestandsliste.md`.
 */
import { useQuery, useSuspenseQuery } from "@tanstack/react-query";
import { useEffect, useId, useState } from "react";
import type { SessionView } from "../../../shared/api.ts";
import { runCommand, useCommand } from "../../commands/index.ts";
import { getEnvelopesQuery, getSessionViewQuery, onPosition, playback, usePlatform } from "../../platform/index.ts";
import { getAxisRange, getContentRange, getAxisFraction, type AxisRange } from "./axis.ts";
import { createAxisView } from "./axisView.ts";
import { TIMELINE_COMMANDS } from "./commands.ts";
import { DayStrip } from "./DayStrip.tsx";
import { EmptyTimelineMessage } from "./EmptyTimelineMessage.tsx";
import { getPlayableRecordings } from "./sounds.ts";
import { keepSpaceFromPressing, playOnSpace } from "./spaceKey.ts";
import { timeline } from "./store.ts";
import { Toolbar } from "./Toolbar.tsx";
import { TrackList } from "./TrackList.tsx";
import { getTracks } from "./tracks.ts";
import { WorkArea } from "./WorkArea.tsx";
import { usePlayer } from "./usePlayer.ts";
import styles from "./Room.module.css";

/**
 * The room “Zeitachse” of a session: at the top a strip with the whole day and a frame around the part one sees,
 * below it a bar with “Abspielen”, the time under the playhead and the zoom, and then the time axis itself, with a
 * ruler of times and one track per device (`TrackList`), and below it the work area with the room's tasks
 * (`WorkArea`). A session in which nothing has a position yet says so and
 * leads back to “Material”. Reads the session's view itself; the route has loaded it.
 */
export function TimelineRoom({ sessionId }: { sessionId: string }) {
  const platform = usePlatform();
  const { data: view } = useSuspenseQuery(getSessionViewQuery(platform, sessionId));
  const range = getAxisRange(view);
  if (!range) return <EmptyTimelineMessage sessionId={sessionId} hasFiles={view.rows.length > 0} />;
  // A new session starts with its own zoom and scroll position.
  return <TimeAxis key={sessionId} view={view} range={range} />;
}

/** Before the envelopes are there, and for a session without analysed sound: none, always the same object. */
const NO_ENVELOPES = {};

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
  // The visible part follows the playhead: a typed time or the playing must not leave it out of sight.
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
  const platform = usePlatform();
  // Not through Suspense: the curves are a picture on top, the axis does not wait for them. Should they fail to come,
  // the bars stay without them; nothing the room needs is lost.
  const { data: envelopes = NO_ENVELOPES } = useQuery(
    getEnvelopesQuery(platform, view.session.id, view.analyzedCount ?? 0),
  );
  const tracks = getTracks(view, range);
  const trackListId = useId();
  const contentRange = getContentRange(view) ?? range;
  usePlayer(getPlayableRecordings(view), contentRange);
  useCommand(TIMELINE_COMMANDS.togglePlayback, () => {
    if (playback.get().playing) playback.pause();
    else playback.play();
  });
  return (
    <div
      className={styles.room}
      onKeyDownCapture={(event) => playOnSpace(event, () => void runCommand(TIMELINE_COMMANDS.togglePlayback))}
      onKeyUpCapture={keepSpaceFromPressing}
    >
      <DayStrip
        tracks={tracks}
        range={range}
        contentRange={contentRange}
        axisView={axisView}
        trackListId={trackListId}
      />
      <div className={styles.column}>
        <Toolbar axisView={axisView} range={range} session={view.session} />
        <TrackList
          id={trackListId}
          view={view}
          tracks={tracks}
          range={range}
          axisView={axisView}
          envelopes={envelopes}
        />
        <WorkArea view={view} />
      </div>
    </div>
  );
}
