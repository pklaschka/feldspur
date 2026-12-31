/**
 * Room “Zeitachse” (timeline): everything the session holds on one axis of time, a track per device, with playback,
 * episodes, the task panel with the clocks and the sidebar of a file. What the old UI did well here in the small is
 * listed in `docs/redesign/bestandsliste.md`.
 */
import { useQuery, useSuspenseQuery } from "@tanstack/react-query";
import { useId } from "react";
import type { SessionView } from "../../../shared/api.ts";
import { runCommand } from "../../commands/index.ts";
import { getEnvelopesQuery, getSessionViewQuery, usePlatform } from "../../platform/index.ts";
import { getAxisRange, getContentRange } from "../../session/index.ts";
import { TIMELINE_COMMANDS } from "./commands.ts";
import { TimelineMinimap } from "./axis/TimelineMinimap.tsx";
import { EmptyTimelineMessage } from "./EmptyTimelineMessage.tsx";
import { preventPressOnSpaceKeyUp, togglePlaybackOnSpaceKeyDown } from "./spaceKey.ts";
import { TimelineToolbar } from "./TimelineToolbar.tsx";
import { Timeline } from "./tracks/Timeline.tsx";
import { getTracks, type Track } from "./tracks/tracks.ts";
import { TaskPanel } from "./taskPanel/TaskPanel.tsx";
import { useTimelinePlayback } from "./playback/useTimelinePlayback.ts";
import { useTimelineViewport } from "./axis/useTimelineViewport.ts";
import { FileInspector } from "./fileInspector/FileInspector.tsx";
import { useInspectedFile } from "./fileInspector/useInspectedFile.ts";
import { useOccupiedRange } from "./tracks/useOccupiedRange.ts";
import { useOpenTask } from "./taskPanel/useOpenTask.ts";
import { ConflictInspector } from "./decisions/conflict/ConflictInspector.tsx";
import { findInspectedDecisionPoint } from "./decisions/decisionPoints.ts";
import styles from "./Room.module.css";

/** Before the envelopes are there, and for a session without analysed sound: none, always the same object. */
const NO_ENVELOPES = {};
/** While nothing in the session has a position. */
const NO_TRACKS: readonly Track[] = [];

/**
 * The room “Zeitachse” of a session: at the top the minimap with the whole day and a frame around the part one sees,
 * below it a bar with “Abspielen”, the time under the playhead and the zoom, and then the time axis itself, with a
 * ruler of times and one track per device (`Timeline`), and below it the task panel with the room's tasks
 * (`TaskPanel`). While the task “Tagebuch” is open, the bar is left out and the axis shows only the diary and the
 * recordings to compare (`focus="diary"`), so the scan below has the height. In a session in which nothing has a
 * position yet, a message that says so and leads to “Material” (`EmptyTimelineMessage`) stands in the place of minimap,
 * bar and axis, and the task panel below it works as ever: an entry without a scan can be made before any file is
 * there (Zuri, 20.12.2026). Reads the session's view itself; the route has loaded it.
 */
export function TimelineRoom({ sessionId }: { sessionId: string }) {
  const platform = usePlatform();
  const { data: sessionView } = useSuspenseQuery(getSessionViewQuery(platform, sessionId));
  // A new session starts with its own zoom and scroll position.
  return <TimelineRoomContent key={sessionId} sessionView={sessionView} />;
}

/**
 * The room of one session, with or without something on the axis: minimap, bar and tracks share one zoom and scroll
 * position, and the playback (`useTimelinePlayback`). The task panel keeps its place in the tree whether the axis is
 * empty or not, so it stays mounted (with the focus in a diary entry's field) when the first entry gets its time and
 * the axis appears above it.
 */
function TimelineRoomContent({ sessionView }: { sessionView: SessionView }) {
  const axisRange = getAxisRange(sessionView);
  const tracks = axisRange ? getTracks(sessionView, axisRange) : NO_TRACKS;
  const viewport = useTimelineViewport(axisRange, useOccupiedRange(sessionView, axisRange, tracks));
  const platform = usePlatform();
  // Not through Suspense: the curves are a picture on top, the axis does not wait for them. Should they fail to come,
  // the bars stay without them; nothing the room needs is lost.
  const envelopes =
    useQuery(getEnvelopesQuery(platform, sessionView.session.id, sessionView.analyzedCount ?? 0)).data ?? NO_ENVELOPES;
  const timelineId = useId();
  const contentRange = getContentRange(sessionView) ?? axisRange;
  useTimelinePlayback(sessionView, contentRange);
  // While the diary is put in place, the axis shrinks to what the task needs, so the scan has the height.
  const isDiaryTaskOpen = useOpenTask() === "diary";
  // Both or neither: the viewport comes into being with the first range of the axis.
  const axis = axisRange && viewport ? { axisRange, viewport, tracks } : null;
  // The children keep their places with or without an axis (an empty place where a part is missing), so the task
  // panel is never mounted anew.
  return (
    <div
      className={styles.room}
      onKeyDownCapture={(event) =>
        togglePlaybackOnSpaceKeyDown(event, () => void runCommand(TIMELINE_COMMANDS.togglePlayback))
      }
      onKeyUpCapture={preventPressOnSpaceKeyUp}
    >
      {axis && (
        <TimelineMinimap
          tracks={axis.tracks}
          axisRange={axis.axisRange}
          contentRange={contentRange ?? axis.axisRange}
          episodes={sessionView.episodes}
          viewport={axis.viewport}
          timelineId={timelineId}
        />
      )}
      <div className={styles.body}>
        <div className={styles.column}>
          {axis && !isDiaryTaskOpen && (
            <TimelineToolbar viewport={axis.viewport} axisRange={axis.axisRange} session={sessionView.session} />
          )}
          {axis ? (
            <Timeline
              focus={isDiaryTaskOpen ? "diary" : undefined}
              id={timelineId}
              sessionView={sessionView}
              tracks={axis.tracks}
              axisRange={axis.axisRange}
              viewport={axis.viewport}
              envelopes={envelopes}
            />
          ) : (
            <EmptyTimelineMessage sessionId={sessionView.session.id} hasFiles={sessionView.sources.length > 0} />
          )}
          <TaskPanel sessionId={sessionView.session.id} />
        </div>
        <RoomInspector sessionView={sessionView} />
      </div>
    </div>
  );
}

/**
 * The sidebar beside the time axis for the file the address names (`?source=`): that of the file, or, while the task
 * “Zu entscheiden” is open and the file is a contradiction or a decision there, that of the decision point. Nothing
 * without a selected file.
 */
function RoomInspector({ sessionView }: { sessionView: SessionView }) {
  const { inspectedFile, closeInspector, closeInspectorOfRemovedFile } = useInspectedFile(sessionView);
  const isDecisionsTaskOpen = useOpenTask() === "decisions";
  if (!inspectedFile) return null;
  const inspectedDecisionPoint = isDecisionsTaskOpen ? findInspectedDecisionPoint(sessionView, inspectedFile.id) : null;
  return inspectedDecisionPoint ? (
    <ConflictInspector
      key={inspectedDecisionPoint.id}
      decisionPoint={inspectedDecisionPoint}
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
