import { useMatches, useNavigate, useParams } from "@tanstack/react-router";
import { TIMELINE_TASK_IDS, TIMELINE_TASK_PATHS, type TimelineTaskId } from "./model/index.ts";

/**
 * The room's task that the address shows (`/session/<session>/timeline/<task>`), for what the room does differently
 * per task (the device set off on the axis belongs to “Uhren”), and for `shell`, whose bar keeps the task when the
 * session switches. Read from the routes that are drawn, not from the location, so what the task panel says around a
 * task changes in the same moment as the task in it (`Outlet`).
 *
 * @returns `null` outside the room “Zeitachse” and while the address names no task, as for a moment before it leads
 *   on to the task open last.
 */
export function useOpenTask(): TimelineTaskId | null {
  return useMatches({
    select: (matches) =>
      TIMELINE_TASK_IDS.find((taskId) => matches.some(({ fullPath }) => fullPath === TIMELINE_TASK_PATHS[taskId])) ??
      null,
  });
}

/**
 * A function that shows the task “Uhren”, for what belongs to it but is reached from elsewhere in the room (the card
 * of an anchor on the axis starts a flow of “Uhren”). The way there leaves the values after the `?` behind, which mark
 * something in the task left.
 *
 * @returns The function; it gives `true` if it led to “Uhren”, `false` if “Uhren” was open already.
 */
export function useShowClocksTaskFunction(): () => boolean {
  const navigate = useNavigate();
  const sessionId = useParams({ strict: false }).sessionId ?? "";
  const isClocksTaskOpen = useOpenTask() === "clocks";
  return () => {
    if (isClocksTaskOpen) return false;
    void navigate({ to: TIMELINE_TASK_PATHS.clocks, params: { sessionId } });
    return true;
  };
}
