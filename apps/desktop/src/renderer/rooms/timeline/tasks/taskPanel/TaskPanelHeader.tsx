import { Trans, useLingui } from "@lingui/react/macro";
import { useId, type ComponentType, type ReactNode } from "react";
import type { SessionView } from "../../../../../shared/api/index.ts";
import { getInvokerProps, IconButton, LinkButton } from "../../../../ui/index.ts";
import { StereoPairCheckHeader } from "../deviceClocks/index.ts";
import { timeline } from "../../store.ts";
import { TaskTabs } from "./TaskTabs.tsx";
import styles from "./TaskPanelHeader.module.css";

/** Properties of `TaskPanelHeader`. */
export interface TaskPanelHeaderProps {
  /** The session's view, from which each tab counts what is still open in its task. */
  sessionView: SessionView;
  /**
   * What the task shown puts between the tabs and the help, all of it things to do: for “Uhren” “Alle eindeutigen
   * übernehmen” and the search (`DeviceClockTaskTools`). What there is to say stands below the head
   * (`TaskProgressLead`).
   */
  tools?: ReactNode;
  /**
   * The explanation of the task shown, behind the link “Wie funktioniert das?”: a component drawing a `popover` with
   * the given id, hung at the link (`DeviceClockHelp`). Without it there is no link.
   */
  help?: ComponentType<{ id: string }>;
  /**
   * Id of the body of the task panel, which the button at the right end folds away and unfolds again. Without it there
   * is no such button: the task is not folded (“Tagebuch”, whose body is the work itself).
   */
  bodyId?: string;
  /**
   * While a suggestion or a set anchor is listened to: goes back to the table of clocks. Then no tab is marked, the
   * tools give way to the title “Zur Kontrolle anhören” (`StereoPairCheckHeader`), and “Uhren” leads back.
   * `undefined` while the task itself is shown.
   */
  onShowClocks?: () => void;
}

/**
 * The head line of the task panel (`TaskPanel`), the same for every task of the room: the tasks as tabs (links, each
 * with the number of what is still open in it), the tools the task shown gives it, “Wie funktioniert das?” with the
 * task's explanation, and the button that folds the task panel to this line. While a suggestion or a set anchor is
 * listened to, no tab is marked, the title “Zur Kontrolle anhören” stands in place of the tools, and help and folding
 * follow right after its quiet word, as in the design.
 */
export function TaskPanelHeader(props: TaskPanelHeaderProps) {
  const { onShowClocks, help: Help, bodyId } = props;
  return (
    <header className={styles.taskPanelHeader} data-listening={onShowClocks !== undefined || undefined}>
      <TaskTabs sessionView={props.sessionView} onShowClocks={onShowClocks} />
      {onShowClocks ? <StereoPairCheckHeader /> : props.tools}
      {(Help || bodyId !== undefined) && (
        <div className={styles.end}>
          {Help && <HelpLink Help={Help} />}
          {bodyId !== undefined && <CollapseButton bodyId={bodyId} />}
        </div>
      )}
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
