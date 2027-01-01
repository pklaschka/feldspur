import { Trans } from "@lingui/react/macro";
import { useEffect, useId, useRef, type ComponentType, type ReactNode } from "react";
import { Button, getInvokerProps, LinkButton } from "../../../../ui/index.ts";
import styles from "./TaskPanelFlowHeader.module.css";

/** Properties of `TaskPanelFlowHeader`. */
export interface TaskPanelFlowHeaderProps {
  /** The title of the flow: the heading of its pane (`h2`, under which the pane's own headings are nested). */
  title: ReactNode;
  /** A quiet word beside the title: what to look at, or what to do. */
  hint: ReactNode;
  /**
   * Leaves the flow for the table of clocks. With it the header is the whole head of the task panel: “Uhren” leads
   * back, the title takes the focus as it appears, and “Wie funktioniert das?” (`Help`) is at the end. Without it the
   * header is inside the head of the task panel, whose tabs lead back.
   */
  onBack?: () => void;
  /**
   * The explanation behind “Wie funktioniert das?” at the end of a header that is the whole head: a component drawing a
   * `popover` with the given id (`TaskHelp`). Without `onBack` it is not drawn: the head of the panel has its own.
   */
  Help?: ComponentType<{ id: string }>;
}

/**
 * The header of a flow in the task panel (`TaskPanelFlow`): its title with a quiet word beside it. A flow that takes
 * the place of the whole head gives `onBack`.
 */
export function TaskPanelFlowHeader({ title, hint, onBack, Help }: TaskPanelFlowHeaderProps) {
  const titleRef = useRef<HTMLHeadingElement>(null);
  const helpId = useId();
  const isWholeHead = onBack !== undefined;
  // Syncs the focus with the flow taking the whole head: its title takes it.
  useEffect(() => {
    if (isWholeHead) titleRef.current?.focus();
  }, [isWholeHead]);
  if (!onBack) {
    return (
      <div className={styles.taskPanelFlowHeader}>
        <h2 className={styles.title}>{title}</h2>
        <p className={styles.hint}>{hint}</p>
      </div>
    );
  }
  return (
    <div className={styles.taskPanelFlowHeader} data-whole-head>
      <Button variant="ghost" size="sm" icon="back" onClick={onBack}>
        <Trans comment="Button in the head of a flow in the task panel that leads back to the table of clocks">
          Uhren
        </Trans>
      </Button>
      <h2 ref={titleRef} tabIndex={-1} className={styles.title}>
        {title}
      </h2>
      <p className={styles.hint}>{hint}</p>
      {Help && (
        <>
          <LinkButton className={styles.helpLink} aria-haspopup="dialog" {...getInvokerProps(helpId, "toggle-popover")}>
            <Trans comment="Link in the head of the task panel that opens a short explanation of the task at hand">
              Wie funktioniert das?
            </Trans>
          </LinkButton>
          <Help id={helpId} />
        </>
      )}
    </div>
  );
}
