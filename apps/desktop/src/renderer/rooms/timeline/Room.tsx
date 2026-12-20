/**
 * Room “Zeitachse” (timeline): everything the session holds on one axis of time, a track per device, with playback,
 * episodes, the task panel with the clocks and the sidebar of a file. What the old UI did well here in the small is
 * listed in `docs/redesign/bestandsliste.md`.
 */
import { useQuery, useSuspenseQuery } from "@tanstack/react-query";
import { useId } from "react";
import type { SessionView } from "../../../shared/api.ts";
import { runCommand, useCommand } from "../../commands/index.ts";
import { getEnvelopesQuery, getSessionViewQuery, playback, usePlatform } from "../../platform/index.ts";
import { getAxisRange, getContentRange, type AxisRange } from "./axis.ts";
import { TIMELINE_COMMANDS } from "./commands.ts";
import { Minimap } from "./Minimap.tsx";
import { EmptyTimelineMessage } from "./EmptyTimelineMessage.tsx";
import { getPlayableRecordings } from "./sounds.ts";
import { keepSpaceFromPressing, playOnSpace } from "./spaceKey.ts";
import { TimelineToolbar } from "./TimelineToolbar.tsx";
import { Timeline } from "./Timeline.tsx";
import { getTracks } from "./tracks.ts";
import { TaskPanel } from "./TaskPanel.tsx";
import { useTimelineViewport } from "./useTimelineViewport.ts";
import { hasNoRecordingToPlay, timeline } from "./store.ts";
import { usePlayer } from "./usePlayer.ts";
import { FileInspector } from "./FileInspector.tsx";
import { useInspectedFile } from "./useInspectedFile.ts";
import { useOpenTask } from "./useOpenTask.ts";
import { ConflictInspector } from "./decisions/ConflictInspector.tsx";
import { findInspectedDecisionPoint } from "./decisions/decisionPoints.ts";
import styles from "./Room.module.css";

/**
 * The room “Zeitachse” of a session: at the top the minimap with the whole day and a frame around the part one sees,
 * below it a bar with “Abspielen”, the time under the playhead and the zoom, and then the time axis itself, with a
 * ruler of times and one track per device (`Timeline`), and below it the task panel with the room's tasks
 * (`TaskPanel`). While the task “Tagebuch” is open, the bar is left out and the axis shows only the diary and the
 * recordings to compare (`focus="diary"`), so the scan below has the height. A session in which nothing has a position yet says so and
 * leads back to “Material”. Reads the session's view itself; the route has loaded it.
 */
export function TimelineRoom({ sessionId }: { sessionId: string }) {
  const platform = usePlatform();
  const { data: sessionView } = useSuspenseQuery(getSessionViewQuery(platform, sessionId));
  const axisRange = getAxisRange(sessionView);
  if (!axisRange) return <EmptyTimelineMessage sessionId={sessionId} hasFiles={sessionView.sources.length > 0} />;
  // A new session starts with its own zoom and scroll position.
  return <TimelineRoomContent key={sessionId} sessionView={sessionView} axisRange={axisRange} />;
}

/** Before the envelopes are there, and for a session without analysed sound: none, always the same object. */
const NO_ENVELOPES = {};

/** The time axis of a session with something on it: minimap, bar and tracks, sharing one zoom and scroll position. */
function TimelineRoomContent({ sessionView, axisRange }: { sessionView: SessionView; axisRange: AxisRange }) {
  const viewport = useTimelineViewport(axisRange);
  const platform = usePlatform();
  // Not through Suspense: the curves are a picture on top, the axis does not wait for them. Should they fail to come,
  // the bars stay without them; nothing the room needs is lost.
  const { data: envelopes = NO_ENVELOPES } = useQuery(
    getEnvelopesQuery(platform, sessionView.session.id, sessionView.analyzedCount ?? 0),
  );
  const tracks = getTracks(sessionView, axisRange);
  const timelineId = useId();
  const contentRange = getContentRange(sessionView) ?? axisRange;
  // While a suggestion is listened to, the shared playback plays its two recordings instead of the axis; while an
  // anchor is set, the recordings in its panes are the ones to hear.
  const hasOwnPlayers = timeline.useValue((state) => state.taskPanelFlow !== null);
  usePlayer(getPlayableRecordings(sessionView), contentRange, hasOwnPlayers);
  const isPlaybackAvailable = !timeline.useValue(hasNoRecordingToPlay);
  // While the diary is put in place, the axis shrinks to what the task needs, so the scan has the height.
  const isDiaryTaskOpen = useOpenTask() === "diary";
  useCommand(
    TIMELINE_COMMANDS.togglePlayback,
    () => {
      if (playback.get().playing) playback.pause();
      else playback.play();
    },
    isPlaybackAvailable,
  );
  return (
    <div
      className={styles.room}
      onKeyDownCapture={(event) => playOnSpace(event, () => void runCommand(TIMELINE_COMMANDS.togglePlayback))}
      onKeyUpCapture={keepSpaceFromPressing}
    >
      <Minimap
        tracks={tracks}
        axisRange={axisRange}
        contentRange={contentRange}
        viewport={viewport}
        timelineId={timelineId}
      />
      <div className={styles.body}>
        <div className={styles.column}>
          {!isDiaryTaskOpen && (
            <TimelineToolbar viewport={viewport} axisRange={axisRange} session={sessionView.session} />
          )}
          <Timeline
            focus={isDiaryTaskOpen ? "diary" : undefined}
            id={timelineId}
            sessionView={sessionView}
            tracks={tracks}
            axisRange={axisRange}
            viewport={viewport}
            envelopes={envelopes}
          />
          <TaskPanel sessionId={sessionView.session.id} />
        </div>
        <RoomInspector sessionView={sessionView} />
      </div>
    </div>
  );
}

/**
 * The sidebar beside the time axis for the file the address names (`?source=`): that of the file, or, while the task
 * “Zu entscheiden” is open and the file is a contradiction or a decision there, that of the point. Nothing without a
 * selected file.
 */
function RoomInspector({ sessionView }: { sessionView: SessionView }) {
  const { inspectedFile, closeInspector, closeInspectorOfRemovedFile } = useInspectedFile(sessionView);
  const isDecisionsTaskOpen = useOpenTask() === "decisions";
  if (!inspectedFile) return null;
  const inspectedPoint = isDecisionsTaskOpen ? findInspectedDecisionPoint(sessionView, inspectedFile.id) : null;
  return inspectedPoint ? (
    <ConflictInspector
      key={inspectedPoint.id}
      point={inspectedPoint}
      sessionView={sessionView}
      onClose={closeInspector}
    />
  ) : (
    <FileInspector
      key={inspectedFile.id}
      source={inspectedFile}
      sessionView={sessionView}
      onClose={closeInspector}
      onRemoved={closeInspectorOfRemovedFile}
    />
  );
}
