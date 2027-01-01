/**
 * Table: rows of the same kind to compare, such as the devices with their clocks or the files of a session. A real
 * `<table>` (Modern Web Guidance, “responsive-table”), so screen readers tell row and column; the content is plain
 * `<thead>`, `<tbody>`, `<tr>`, `<th>` and `<td>`, which get their look here.
 *
 * - Numbers and times stand right-aligned with `data-align="end"` on the cell.
 * - The chosen row carries `aria-current="true"`; what chooses it is a button or link inside the row.
 * - With `maxHeight` the table scrolls inside itself and keeps its head in view. It is then a named region; while it
 *   really scrolls, the keyboard reaches it in order to scroll it.
 *
 * - With `stacksWhereNarrow` each row becomes a small block where the table's place is too narrow for its columns
 *   (the app enlarged in a small window). Its cells then follow one another in lines: a cell with
 *   `data-stacked="line"` takes a line of its own, `data-stacked="rest"` what the others leave of theirs, and
 *   `data-column-label` puts the name of its column in front, as the head has it (no colon), for a value that does not
 *   explain itself.
 */
import { useId, type ReactNode } from "react";
import { toCSSVars } from "../cssVars.ts";
import { cx } from "../cx.ts";
import { useOverflows } from "./overflow.ts";
import styles from "./Table.module.css";

/** Properties of `Table`. */
export interface TableProps {
  /** Says what the table lists; shown above it and read as its name. */
  caption: ReactNode;
  /** Keeps the caption for screen readers only, where a heading directly above already says it. */
  captionHidden?: boolean;
  /** Height from which the table scrolls inside itself, as a CSS length (`"18rem"`). */
  maxHeight?: string;
  /** Lower rows for long lists. */
  dense?: boolean;
  /**
   * Centres each cell in its row, with more room above and below: for content of unlike height (a framed label, a name
   * with a remark, badges on two lines). On the shared baseline of the other tables a frame hangs above its neighbours.
   */
  hasCenteredRows?: boolean;
  /** The rows become blocks where the table's place is narrow, instead of the table scrolling sideways. */
  stacksWhereNarrow?: boolean;
  className?: string;
  /** `<thead>` and `<tbody>`. */
  children: ReactNode;
}

/** A table with caption, head that stays in view and rows that can be marked as chosen. */
export function Table(props: TableProps) {
  const captionId = useId();
  const scrolls = props.maxHeight !== undefined;
  const [wrap, overflows] = useOverflows<HTMLDivElement>();
  return (
    <div
      ref={wrap}
      className={cx(styles.table, props.className)}
      data-stacks-where-narrow={props.stacksWhereNarrow || undefined}
      style={toCSSVars({ "max-height": props.maxHeight })}
      {...(scrolls ? { role: "region", "aria-labelledby": captionId, tabIndex: overflows ? 0 : undefined } : undefined)}
    >
      <table data-dense={props.dense || undefined} data-has-centered-rows={props.hasCenteredRows || undefined}>
        <caption id={captionId} data-visually-hidden={props.captionHidden || undefined}>
          {props.caption}
        </caption>
        {props.children}
      </table>
    </div>
  );
}
