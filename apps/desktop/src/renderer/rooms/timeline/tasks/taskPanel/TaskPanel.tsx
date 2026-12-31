import { useLingui } from "@lingui/react/macro";
import { Outlet } from "@tanstack/react-router";
import { useEffect } from "react";
import { timeline } from "../../store.ts";
import { useOpenTask } from "./useOpenTask.ts";
import { useTaskCommands } from "./useTaskCommands.ts";
import styles from "./TaskPanel.module.css";

/**
 * The task panel below the tracks (“Arbeitsbereich”): a sheet that shows the task the address names, each a child
 * route of the room with its own head (`TaskPanelHeader`: the tasks as tabs, the task's tools and help): “Uhren”
 * (`DeviceClockTask`), “Tagebuch” (`DiaryTask`) and “Zu entscheiden” (`DecisionsTask`). The keys `1` to `3` show the
 * tasks while the room is open. The sheet says which task it shows (`data-task`), since “Tagebuch” takes all the
 * height the window leaves. It remembers the task shown, which the room opens again when its address names none.
 * Leaving the room forgets the clocks that were just synced.
 */
export function TaskPanel({ sessionId }: { sessionId: string }) {
  const { t } = useLingui();
  useTaskCommands(sessionId);
  const openTask = useOpenTask();
  // Syncs the room's store with leaving the room: the clocks just synced are no longer marked as “eben abgeglichen”.
  useEffect(() => () => timeline.send({ type: "setJustSyncedDevices", deviceIds: [] }), []);
  // Syncs the room's store with the task the address shows: the room opens it again when its address names none.
  useEffect(() => {
    if (openTask) timeline.send({ type: "rememberOpenTask", taskId: openTask });
  }, [openTask]);
  return (
    <section
      className={styles.taskPanel}
      // “Tagebuch” fills what the window leaves below the tracks; the other tasks are as high as their content.
      data-task={openTask ?? undefined}
      aria-label={t({
        comment: "Name of the region below the time axis in which the room's tasks are worked through",
        message: "Arbeitsbereich",
      })}
    >
      <Outlet />
    </section>
  );
}
