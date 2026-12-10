import type { ReactNode } from "react";
import { Caption } from "../../ui/index.ts";
import styles from "./Row.module.css";

/**
 * A named row of states of one building block, inside a `Stage`. The name is a heading, so the gallery can be read
 * row by row.
 *
 * @param props.column Sets the states below one another instead of beside, for states as wide as the row.
 */
export function Row(props: { label: string; column?: boolean; children: ReactNode }) {
  return (
    <section className={styles.row}>
      <Caption as="h2">{props.label}</Caption>
      <div className={styles.states} data-column={props.column || undefined}>
        {props.children}
      </div>
    </section>
  );
}
