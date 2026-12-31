import type { ReactNode } from "react";
import { toCSSVars } from "../../../ui/index.ts";
import styles from "./Column.module.css";

/** Widths a column of the gallery may have at most, as CSS lengths. */
const COLUMN_WIDTH = {
  /** A menu or a small control on its own. */
  small: "20rem",
  /** A dialog or a form. */
  narrow: "36rem",
  /** A sheet with text. */
  medium: "42rem",
  /** No limit: takes what its place offers. */
  full: undefined,
} as const satisfies Record<string, string | undefined>;

/**
 * Things below one another, as a form sets its fields: gives a building block the width it has in the app.
 *
 * @param props.width How wide the column may get at most; `full` (no limit) by default.
 * @param props.end Sets the content to the right edge instead, for what lines up with the end of its control.
 */
export function Column(props: { width?: keyof typeof COLUMN_WIDTH; end?: boolean; children: ReactNode }) {
  return (
    <div
      className={styles.column}
      data-end={props.end || undefined}
      style={toCSSVars({ width: COLUMN_WIDTH[props.width ?? "full"] })}
    >
      {props.children}
    </div>
  );
}
