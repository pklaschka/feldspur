/**
 * The sentence that says what a task of the task panel is about (“**Zuerst die Uhren.** Jedes Gerät braucht …”): its
 * first sentence set bold in the reading face, as in the design.
 */
import type { ReactNode } from "react";
import { cx } from "../../ui/index.ts";
import styles from "./TaskLead.module.css";

/** Where the sentence stands, each with its class in `TaskLead.module.css`; below the head needs none. */
const TASK_LEAD_PLACEMENTS = {
  /** On a line of its own below the head of the task panel (“Uhren”, “Zu entscheiden”). */
  belowHeader: undefined,
  /** In the head of the task panel, after the tabs, cut short where it does not fit (“Tagebuch”). */
  inHeader: styles.inHeader,
} as const satisfies Record<string, string | undefined>;

/**
 * The sentence of a task in the task panel: what the task is about, its first part in `<b>` (set bold in the reading
 * face). Below the head of the task panel, or inside it after the tabs (`placement="inHeader"`).
 */
export function TaskLead(props: { placement?: keyof typeof TASK_LEAD_PLACEMENTS; children: ReactNode }) {
  return (
    <p className={cx(styles.taskLead, TASK_LEAD_PLACEMENTS[props.placement ?? "belowHeader"])}>{props.children}</p>
  );
}
