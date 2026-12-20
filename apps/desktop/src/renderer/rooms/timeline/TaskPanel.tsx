import { useLingui } from "@lingui/react/macro";
import { Outlet } from "@tanstack/react-router";
import { useEffect } from "react";
import { timeline } from "./store.ts";
import { useTaskCommands } from "./useTaskCommands.ts";
import styles from "./TaskPanel.module.css";

/**
 * The task panel below the tracks (“Arbeitsbereich”): a sheet that shows the task the address names, each a child
 * route of the room with its own head (`TaskPanelHeader`: the tasks as tabs, the task's tools and help): “Uhren”
 * (`DeviceClockTask`), “Tagebuch” (`DiaryTask`) and “Zu entscheiden” (`DecisionsTask`). The keys `1` to `3` show the
 * tasks while the room is open. Leaving the room forgets the clocks that were just synced.
 */
export function TaskPanel({ sessionId }: { sessionId: string }) {
  const { t } = useLingui();
  useTaskCommands(sessionId);
  useEffect(() => () => timeline.send({ type: "setJustSyncedDevices", deviceIds: [] }), []);
  return (
    <section
      className={styles.taskPanel}
      aria-label={t({
        comment: "Name of the region below the time axis in which the room's tasks are worked through",
        message: "Arbeitsbereich",
      })}
    >
      <Outlet />
    </section>
  );
}
