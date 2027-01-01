/**
 * The layout of a part of “Projekt und Datensatz”: the main sheet and with it an explaining box and a sentence. Beside
 * a form they form a narrow column, below a table as a row. Where the page is too narrow for two columns, the narrow
 * one moves below the sheet.
 */
import type { ReactNode } from "react";
import { cx } from "../ui/index.ts";
import styles from "./WithAside.module.css";

/** Where the explaining box and its sentence are placed, each with its class in `WithAside.module.css`. */
const ASIDE_LAYOUTS = {
  /**
   * In a narrow column beside a form that is itself kept narrow, as wide as a form reads well: the two are side by side
   * already in a window of 1440 px (design screen `projekt`).
   */
  besideNarrowForm: styles.asideBesideNarrowForm,
  /** In a narrow column beside a form that takes all the room that is left (design screen `projekt-vorgaben`). */
  besideForm: styles.asideBesideForm,
  /**
   * Below a table, which needs the whole width: the box as a narrow card at the left, the sentence beside it (design
   * screens `projekt-forschende`, `projekt-sicherungen`, `projekt-protokoll`).
   */
  belowTable: styles.asideBelowTable,
} as const satisfies Record<string, string>;

/**
 * Sets a main sheet together with an explaining box and a sentence: beside a form, below a table.
 *
 * @param props.aside The box, usually a quiet `Sheet`. Without it the box is left out, together with its note.
 * @param props.note One sentence beside or below the box, in small muted type.
 * @param props.asideLayout Where box and sentence are placed: beside the main sheet (a form) or below it (a table).
 * @param props.children The main sheet.
 */
export function WithAside(props: {
  aside: ReactNode;
  note: ReactNode;
  asideLayout: keyof typeof ASIDE_LAYOUTS;
  children: ReactNode;
}) {
  return (
    <div className={styles.withAside}>
      <div className={cx(styles.mainAndAside, ASIDE_LAYOUTS[props.asideLayout])}>
        {props.children}
        {props.aside && (
          <aside className={styles.aside}>
            {props.aside}
            <p className={styles.asideNote}>{props.note}</p>
          </aside>
        )}
      </div>
    </div>
  );
}
