import { Trans, useLingui } from "@lingui/react/macro";
import { type ComponentType, useId } from "react";
import type { SessionView } from "../../../../../shared/api/index.ts";
import { getInvokerProps, IconButton, LinkButton } from "../../../../ui/index.ts";
import { timeline } from "../../store.ts";
import type { TimelineTaskId } from "../../model/index.ts";
import { TIMELINE_TASKS } from "./tasks.ts";
import { TaskTabs } from "./TaskTabs.tsx";
import styles from "./TaskPanelHeader.module.css";

/** Properties of `TaskPanelHeader`. */
export interface TaskPanelHeaderProps {
  /** The task shown, whose tools and help the head shows. */
  taskId: TimelineTaskId;
  /** The session's view, from which each tab counts what is still open in its task. */
  sessionView: SessionView;
  /** Id of the body of the task panel, which the button at the right end folds away and unfolds again. */
  bodyId: string;
  /**
   * While a flow replaces the task (a suggestion or a set anchor is listened to): no tab is marked, the
   * title of the flow replaces the tools, and “Uhren” leads back to the table of clocks.
   */
  isFlowShown: boolean;
}

/**
 * The head line of the task panel (`TaskPanel`), the same for every task of the room: the tasks as tabs (links, each
 * with the number of what is still open in it), the tools of the task shown, “Wie funktioniert das?” with the task's
 * explanation, and, where the task can be folded, the button that folds the task panel to this line. While a
 * suggestion or a set anchor is listened to, no tab is marked, the title “Zur Kontrolle anhören” replaces the
 * tools, and help and folding follow right after its quiet word, as in the design.
 */
export function TaskPanelHeader({ taskId, sessionView, bodyId, isFlowShown }: TaskPanelHeaderProps) {
  const { Tools, Help, isFoldable } = TIMELINE_TASKS[taskId];
  return (
    <header className={styles.taskPanelHeader} data-flow-shown={isFlowShown || undefined}>
      <TaskTabs
        sessionView={sessionView}
        onShowClocks={isFlowShown ? () => timeline.send({ type: "endFlow" }) : undefined}
      />
      <Tools sessionView={sessionView} isFlowShown={isFlowShown} />
      <div className={styles.end}>
        <HelpLink Help={Help} />
        {isFoldable && <CollapseButton bodyId={bodyId} />}
      </div>
    </header>
  );
}

/** “Wie funktioniert das?” and the explanation it opens, hung at the link. */
function HelpLink({ Help }: { Help: ComponentType<{ id: string }> }) {
  const helpId = useId();
  return (
    <>
      <LinkButton className={styles.helpLink} aria-haspopup="dialog" {...getInvokerProps(helpId, "toggle-popover")}>
        <Trans comment="Link in the head of the task panel that opens a short explanation of the task at hand">
          Wie funktioniert das?
        </Trans>
      </LinkButton>
      <Help id={helpId} />
    </>
  );
}

/** The button that folds the task panel to its head line and unfolds it again; the room's store keeps which. */
function CollapseButton({ bodyId }: { bodyId: string }) {
  const { t } = useLingui();
  const isCollapsed = timeline.useValue((state) => state.isTaskPanelCollapsed);
  return (
    <IconButton
      icon="chevron"
      variant="ghost"
      size="sm"
      className={styles.collapseButton}
      aria-expanded={!isCollapsed}
      aria-controls={bodyId}
      label={
        isCollapsed
          ? t({
              comment: "Name of the button that unfolds the task panel again",
              message: "Arbeitsbereich ausklappen",
            })
          : t({
              comment: "Name of the button that folds the task panel to its head",
              message: "Arbeitsbereich einklappen",
            })
      }
      onClick={() => timeline.send({ type: "toggleTaskPanel" })}
    />
  );
}
