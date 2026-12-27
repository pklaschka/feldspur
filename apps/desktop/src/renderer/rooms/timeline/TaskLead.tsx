import type { ReactNode } from "react";
import styles from "./TaskLead.module.css";

/**
 * The sentence of a task in the task panel, on a line of its own below the head (“**Zuerst die Uhren.** Jedes Gerät
 * braucht …”): its first sentence in `<b>`, set bold in the reading face as in the design. In the same place in every
 * task and every state of it (`TaskProgressLead` picks the sentence).
 */
export function TaskLead({ children }: { children: ReactNode }) {
  return <p className={styles.taskLead}>{children}</p>;
}
