/**
 * Scrolling list (= „rollende Liste“): a long list in a fixed height, such as the files found in a folder. As long as
 * something follows below, the lower edge fades out; at the end of the list it is sharp again. So nobody takes the
 * visible part for the whole (#166).
 *
 * The fading is CSS alone (`ui.css`): a mask driven by the scroll position of the list itself. A list that fits
 * without scrolling has no fading.
 */
import type { ReactNode } from "react";
import { cx } from "./cx.ts";

/** Properties of `ScrollList`. */
export interface ScrollListProps {
  /** Says what the list holds; the keyboard reaches the list in order to scroll it, and screen readers name it so. */
  label: string;
  /** Height from which the list scrolls, as a CSS length (`"14rem"`). */
  maxHeight: string;
  className?: string;
  children: ReactNode;
}

/** A list of fixed height whose lower edge fades while more follows. */
export function ScrollList(props: ScrollListProps) {
  return (
    <div
      role="group"
      aria-label={props.label}
      tabIndex={0}
      className={cx("ui-scroll-list", props.className)}
      style={{ maxBlockSize: props.maxHeight }}
    >
      {props.children}
    </div>
  );
}
