/**
 * A box split into panes (`Split` with its `Pane`s). Both live in one file: a `Pane` exists only inside a `Split`,
 * and the two share one stylesheet.
 */
import type { ReactNode } from "react";
import { toCSSVars } from "../../../ui/index.ts";
import styles from "./Split.module.css";

/**
 * A box split into `Pane`s side by side, with a `Resizer` between them: stands for a page with a side panel, so the
 * panel and its edge can be shown without a whole page.
 */
export function Split(props: { children: ReactNode }) {
  return <div className={styles.split}>{props.children}</div>;
}

/**
 * One pane of a `Split`.
 *
 * @param props.width Fixed width in pixels; without it the pane takes the rest and is set off by a line.
 */
export function Pane(props: { width?: number; children: ReactNode }) {
  return (
    <div
      className={styles.pane}
      data-rest={props.width === undefined || undefined}
      style={toCSSVars({ width: props.width })}
    >
      {props.children}
    </div>
  );
}
