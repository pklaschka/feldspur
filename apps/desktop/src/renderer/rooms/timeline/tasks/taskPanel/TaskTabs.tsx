/**
 * The tabs of the task panel: one link per task of the room, as in the head of a session the rooms are. Each task has
 * its own address (`/session/<session>/timeline/<task>`), so the tabs are navigation, not an ARIA tab list (Modern
 * Web Guidance, “tabs”: no tab pattern for page navigation). `TaskTab` is a part of the row and is defined here with
 * it.
 */
import { useLingui } from "@lingui/react/macro";
import { createLink } from "@tanstack/react-router";
import { useId } from "react";
import type { SessionView } from "../../../../../shared/api/index.ts";
import { useCommandInfo } from "../../../../commands/index.ts";
import { getTooltipProps, Kbd, SegmentedLink, SegmentedNav, Tooltip } from "../../../../ui/index.ts";
import { TIMELINE_TASK_IDS, TIMELINE_TASK_PATHS, type TimelineTaskId } from "../../model/index.ts";
import { TIMELINE_TASKS } from "./tasks.ts";
import styles from "./TaskTabs.module.css";

/** A tab: a link of the router drawn as a segment of a segmented row. */
const TaskLink = createLink(SegmentedLink);

/**
 * The room's tasks as a row of links (“Uhren 2 | Tagebuch 3 | Zu entscheiden 2”): each with the number of what is still
 * open in it, a tooltip that says so before the task's key, and marked while its task is shown. Shown at the start of
 * the head of the task panel (`TaskPanelHeader`).
 *
 * @param props.onShowClocks While a flow of “Uhren” is shown instead of the table (listening to a suggestion): no tab
 *   is marked, and “Uhren” leads back to the table. `undefined` while the task itself is shown.
 */
export function TaskTabs(props: { sessionView: SessionView; onShowClocks?: () => void }) {
  const { t } = useLingui();
  return (
    <SegmentedNav
      className={styles.taskTabs}
      label={t({ comment: "Name of the tabs in the task panel of the room “Zeitachse”", message: "Aufgabe" })}
    >
      {TIMELINE_TASK_IDS.map((taskId) => (
        <TaskTab
          key={taskId}
          taskId={taskId}
          sessionView={props.sessionView}
          isCurrent={props.onShowClocks ? false : undefined}
          onClick={taskId === "clocks" ? props.onShowClocks : undefined}
        />
      ))}
    </SegmentedNav>
  );
}

/**
 * One task's tab: name and count, linking to the task, with the tooltip from the design (“Dann: 3 Scanseiten noch
 * nicht eingeordnet” and the key).
 */
function TaskTab(props: {
  taskId: TimelineTaskId;
  sessionView: SessionView;
  /** `false` while no tab is to be marked; otherwise the router marks the tab of the task shown. */
  isCurrent: false | undefined;
  /** Runs before the link leads on; `undefined` for nothing. */
  onClick: (() => void) | undefined;
}) {
  const { i18n } = useLingui();
  const tooltipId = useId();
  const task = TIMELINE_TASKS[props.taskId];
  const commandInfo = useCommandInfo(task.command);
  const openCount = task.countOpen(props.sessionView);
  return (
    <>
      <TaskLink
        to={TIMELINE_TASK_PATHS[props.taskId]}
        params={{ sessionId: props.sessionView.session.id }}
        label={i18n._(task.label)}
        count={openCount || undefined}
        isCurrent={props.isCurrent}
        onClick={props.onClick}
        aria-keyshortcuts={commandInfo.ariaKeys}
        {...getTooltipProps(tooltipId, true)}
      />
      <Tooltip id={tooltipId} describes>
        {i18n._(task.getTooltip(openCount))}
        {commandInfo.keys && <Kbd className={styles.taskTabKeys} keys={commandInfo.keyParts} />}
      </Tooltip>
    </>
  );
}
