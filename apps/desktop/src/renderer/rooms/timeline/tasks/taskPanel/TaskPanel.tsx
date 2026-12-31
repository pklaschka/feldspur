import { useLingui } from "@lingui/react/macro";
import { Outlet } from "@tanstack/react-router";
import { useEffect, useId } from "react";
import type { SessionView } from "../../../../../shared/api/index.ts";
import { timeline } from "../../store.ts";
import { TaskPanelHeader } from "./TaskPanelHeader.tsx";
import { TaskProgressLead } from "./TaskProgressLead.tsx";
import { TIMELINE_TASKS, type TimelineTask } from "./tasks.ts";
import { useOpenTask } from "../../useOpenTask.ts";
import { useTaskCommands } from "./useTaskCommands.ts";
import styles from "./TaskPanel.module.css";

/**
 * The task panel below the tracks (“Arbeitsbereich”): a sheet that shows the task the address names, each a child
 * route of the room: “Uhren” (`DeviceClockTask`), “Tagebuch” (`DiaryTask`) and “Zu entscheiden” (`DecisionsTask`).
 * Around every task the panel draws the same: the head (`TaskPanelHeader`: the tasks as tabs, the task's tools and help,
 * the button that folds the panel) and the sentence of the task (`TaskProgressLead`); what differs per task it finds in
 * `TIMELINE_TASKS`. While a flow of “Uhren” replaces its table, there is no sentence, and a flow with a
 * header of its own takes the place of the head too (`TimelineTask.findShownFlow`). The keys `1` to `3` show the tasks
 * while the room is open. The sheet says which task it shows (`data-task`), since “Tagebuch” takes all the height the
 * window leaves. It remembers the task shown, which the room opens again when its address names none. Leaving the room
 * forgets the clocks that were just synced.
 */
export function TaskPanel({ sessionView }: { sessionView: SessionView }) {
  const { t } = useLingui();
  useTaskCommands(sessionView.session.id);
  const openTaskId = useOpenTask();
  const openTask: TimelineTask | null = openTaskId && TIMELINE_TASKS[openTaskId];
  const bodyId = useId();
  const isCollapsed = timeline.useValue((state) => state.isTaskPanelCollapsed);
  const taskPanelFlow = timeline.useValue((state) => state.taskPanelFlow);
  const shownFlow = openTask?.findShownFlow?.(taskPanelFlow, sessionView) ?? null;
  const isHeadShown = !shownFlow?.hasOwnHeader;
  const isBodyHidden = isCollapsed && isHeadShown && openTask?.isFoldable === true;
  // Syncs the room's store with leaving the room: the clocks just synced are no longer marked as “eben abgeglichen”.
  useEffect(() => () => timeline.send({ type: "setJustSyncedDevices", deviceIds: [] }), []);
  // Syncs the room's store with the task the address shows: the room opens it again when its address names none.
  useEffect(() => {
    if (openTaskId) timeline.send({ type: "rememberOpenTask", taskId: openTaskId });
  }, [openTaskId]);
  return (
    <section
      className={styles.taskPanel}
      // “Tagebuch” fills what the window leaves below the tracks; the other tasks are as high as their content.
      data-task={openTaskId ?? undefined}
      aria-label={t({
        comment: "Name of the region below the time axis in which the room's tasks are worked through",
        message: "Arbeitsbereich",
      })}
    >
      {openTaskId && isHeadShown && (
        <TaskPanelHeader
          // A head of its own per task: an open explanation and what a tool is at do not go over to the next task.
          key={openTaskId}
          taskId={openTaskId}
          sessionView={sessionView}
          bodyId={bodyId}
          isFlowShown={shownFlow !== null}
        />
      )}
      {/* The same element for every task and flow: another one would remount the task, which ends its flow. */}
      <div id={bodyId} className={styles.body} hidden={isBodyHidden}>
        {openTaskId && !shownFlow && <TaskProgressLead taskId={openTaskId} sessionView={sessionView} />}
        <Outlet />
      </div>
    </section>
  );
}
