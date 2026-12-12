/**
 * Caption (= „Rubrik“): the small line in capitals above a group, such as “Einsätze” above the list of sessions or the
 * name of a fact above its value. It names what follows and steps back behind it.
 */
import type { ReactNode } from "react";
import styles from "./Caption.module.css";
import { joinClassNames } from "./cx.ts";

/**
 * A small line in capitals that names the group below it.
 *
 * @param props.as The element: a heading where the caption opens a section, `dt` in a list of facts, otherwise a
 *   plain `span`.
 */
export function Caption(props: {
  as?: "h2" | "h3" | "dt" | "span";
  id?: string;
  className?: string;
  children: ReactNode;
}) {
  const Element = props.as ?? "span";
  return (
    <Element id={props.id} className={joinClassNames(styles.caption, props.className)}>
      {props.children}
    </Element>
  );
}
