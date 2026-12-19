/**
 * The layout of a part of “Projekt und Datensatz”: the main sheet and beside it a narrow column with an explaining
 * box and a line below it. Where the page is too narrow for two columns, the narrow one moves below the sheet.
 */
import type { ReactNode } from "react";
import styles from "./WithAside.module.css";

/**
 * Sets a main sheet and a narrow explaining column side by side, or one below the other where there is no room.
 *
 * @param props.aside The box in the narrow column, usually a quiet `Sheet`. Without it the column is left out,
 *   together with its note.
 * @param props.note One sentence below the box, in small muted type.
 * @param props.children The main sheet.
 */
export function WithAside(props: { aside: ReactNode; note: ReactNode; children: ReactNode }) {
  return (
    <div className={styles.withAside}>
      <div className={styles.asideColumns}>
        {props.children}
        {props.aside && (
          <aside className={styles.asideColumn}>
            {props.aside}
            <p className={styles.asideNote}>{props.note}</p>
          </aside>
        )}
      </div>
    </div>
  );
}
