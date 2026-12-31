import type { ReactNode } from "react";
import type { SourceView } from "../../../../../../shared/api/index.ts";
import styles from "./DecisionPointSubject.module.css";

/** Properties of `DecisionPointSubject`. */
export interface DecisionPointSubjectProps {
  /** The file the decision point is about (the first of a group). */
  source: SourceView;
  /** What stands in the place of the file's short label, such as “40 Videos” for a group. */
  label?: string;
  isOpen: boolean;
  onOpen: () => void;
  /** The sentence on what is open. */
  children: ReactNode;
}

/**
 * What a row of the list of decision points is about: the file's short label in the color of its kind and a sentence,
 * as one button that opens the decision point (selects the file on the axis). The open one says so to screen readers
 * (`aria-current`).
 */
export function DecisionPointSubject({ source, label, isOpen, onOpen, children }: DecisionPointSubjectProps) {
  return (
    <button
      type="button"
      className={styles.decisionPointSubject}
      aria-current={isOpen ? "true" : undefined}
      onClick={onOpen}
    >
      <strong className={styles.label} data-kind={source.sourceKind}>
        {label ?? source.label}
      </strong>{" "}
      {children}
    </button>
  );
}
