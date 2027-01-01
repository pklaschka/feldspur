/**
 * Caption (= „Rubrik“): the small line in capitals above a group, such as “Einsätze” above the list of sessions or the
 * name of a fact above its value. It names what follows and steps back behind it.
 */
import type { ReactNode } from "react";
import styles from "./Caption.module.css";
import { cx } from "../cx.ts";

/** Where a caption can be, each with the element it is rendered as. */
const CAPTION_ELEMENTS = {
  /** It opens a section of the page. */
  h2: "h2",
  /** It opens a section within a section. */
  h3: "h3",
  /** It names a fact in a list of facts (`<dl>`). */
  dt: "dt",
  /** Anywhere else: a plain line. */
  span: "span",
} as const satisfies Record<string, string>;

/**
 * A small line in capitals that names the group below it.
 *
 * @param props.as The element: a heading where the caption opens a section, `dt` in a list of facts, otherwise a
 *   plain `span`.
 */
export function Caption(props: {
  as?: keyof typeof CAPTION_ELEMENTS;
  id?: string;
  className?: string;
  children: ReactNode;
}) {
  const Element = CAPTION_ELEMENTS[props.as ?? "span"];
  return (
    <Element id={props.id} className={cx(styles.caption, props.className)}>
      {props.children}
    </Element>
  );
}
