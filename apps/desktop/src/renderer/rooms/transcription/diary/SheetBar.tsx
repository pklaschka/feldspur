/**
 * The line above a sheet of the room “Transkription”: the diary transcription sheet and the sheet of a file kept as
 * context.
 */
import type { ReactNode } from "react";
import styles from "./SheetBar.module.css";

/** Properties of `SheetBar`. */
export interface SheetBarProps {
  /** The short label of what is open (“T-02”, “K 2”). */
  label: string;
  /** Whether it is a context item: its label then has the colour of context, not of the diary. */
  isContext: boolean;
  /** What is open, in words (“Eintrag 2 von 3”, “Kontext”). */
  title: ReactNode;
  /** When it was noted and what it refers to, or “ohne Uhrzeit”; a time in `<strong>` stands out large. */
  detail: ReactNode;
  /** What stands at the right end: the switch, a link. */
  children?: ReactNode;
}

/**
 * The line above a sheet of the room “Transkription”: short label, what is open as a heading, a detail with the time, and at
 * the right end whatever the sheet offers there.
 */
export function SheetBar(props: SheetBarProps) {
  return (
    <div className={styles.sheetBar}>
      <b className={styles.label} data-context={props.isContext || undefined}>
        {props.label}
      </b>
      <h3 className={styles.title}>{props.title}</h3>
      <span className={styles.detail}>{props.detail}</span>
      <span className={styles.actions}>{props.children}</span>
    </div>
  );
}
