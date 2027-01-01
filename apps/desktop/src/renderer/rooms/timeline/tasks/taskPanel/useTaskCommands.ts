import { useNavigate } from "@tanstack/react-router";
import { useCommand } from "../../../../commands/index.ts";
import { TIMELINE_TASK_PATHS, type TimelineTaskId } from "../../model/index.ts";
import { TIMELINE_TASKS } from "./tasks.ts";

/**
 * Lets the keys `1`, `2` and `3` show the room's tasks while the room is open, also while a flow covers the tabs:
 * leaving “Uhren” ends its flow.
 */
export function useTaskCommands(sessionId: string): void {
  const navigate = useNavigate();
  const showTask = (taskId: TimelineTaskId) =>
    void navigate({ to: TIMELINE_TASK_PATHS[taskId], params: { sessionId } });
  useCommand(TIMELINE_TASKS.clocks.command, () => showTask("clocks"));
  useCommand(TIMELINE_TASKS.diary.command, () => showTask("diary"));
  useCommand(TIMELINE_TASKS.decisions.command, () => showTask("decisions"));
}
