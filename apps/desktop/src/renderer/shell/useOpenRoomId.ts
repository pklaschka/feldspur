import { useMatchRoute, useParams } from "@tanstack/react-router";
import { TIMELINE_TASKS, type TimelineTaskId } from "../rooms/timeline/index.ts";

/**
 * Id of the room the address shows, as it stands in the address (`/session/<session>/<room>`): the room “Zeitachse”
 * has a route of its own (`router.tsx`, its tasks are part of the address), every other room is the parameter `$room`.
 *
 * @returns `undefined` outside a session; any other word after the session as it stands, also one that names no room.
 */
export function useOpenRoomId(): string | undefined {
  const { room } = useParams({ strict: false });
  const matchRoute = useMatchRoute();
  const isTimelineOpen = matchRoute({ to: "/session/$sessionId/timeline", fuzzy: true }) !== false;
  return isTimelineOpen ? "timeline" : room;
}

/**
 * The task of the room “Zeitachse” the address shows (`/session/<session>/timeline/<task>`), so that switching the
 * session keeps it.
 *
 * @returns `undefined` outside the room “Zeitachse”, and for the moment before the room leads on to its first task.
 */
export function useOpenTimelineTaskId(): TimelineTaskId | undefined {
  const matchRoute = useMatchRoute();
  return (Object.keys(TIMELINE_TASKS) as TimelineTaskId[]).find(
    (taskId) => matchRoute({ to: TIMELINE_TASKS[taskId].to }) !== false,
  );
}
