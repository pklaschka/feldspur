import type { ReactNode } from "react";
import styles from "./RowSentence.module.css";

/**
 * The sentence of a row of the list of points to decide that cannot be opened (files waiting for their device's
 * clock): plain text in the place where the other rows have the button of `DecisionPointSubject`.
 */
export function RowSentence({ children }: { children: ReactNode }) {
  return <span className={styles.rowSentence}>{children}</span>;
}
