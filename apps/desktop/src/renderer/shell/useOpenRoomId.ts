import { useMatchRoute, useParams } from "@tanstack/react-router";

/**
 * Id of the room the address shows, as it appears in the address (`/session/<session>/<room>`): the room “Zeitachse”
 * has a route of its own (`router.tsx`, its tasks are part of the address), every other room is the parameter `$room`.
 *
 * @returns `undefined` outside a session; any other word after the session unchanged, even one that names no room.
 */
export function useOpenRoomId(): string | undefined {
  const { room } = useParams({ strict: false });
  const matchRoute = useMatchRoute();
  const isTimelineOpen = matchRoute({ to: "/session/$sessionId/timeline", fuzzy: true }) !== false;
  return isTimelineOpen ? "timeline" : room;
}
