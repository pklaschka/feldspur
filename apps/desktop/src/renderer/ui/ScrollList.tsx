/**
 * Scrolling list (= „rollende Liste“): a long list in a fixed height, such as the files found in a folder. As long as
 * something follows below, the lower edge fades out; at the end of the list it is sharp again. So nobody takes the
 * visible part for the whole (#166).
 *
 * The fading is CSS alone (`ScrollList.module.css`): a mask driven by the scroll position of the list itself. A list that fits
 * without scrolling has no fading.
 */
import type { ReactNode } from "react";
import { toCssVars } from "./cssVars.ts";
import { joinClassNames } from "./cx.ts";
import { useOverflows } from "./overflow.ts";
import styles from "./ScrollList.module.css";

/** Properties of `ScrollList`. */
export interface ScrollListProps {
  /**
   * Says what the list holds. While the list scrolls, the keyboard reaches it in order to scroll it, and screen
   * readers name it so; a list that fits is no stop on the way.
   */
  label: string;
  /** Height from which the list scrolls, as a CSS length (`"14rem"`). */
  maxHeight: string;
  className?: string;
  children: ReactNode;
}

/** A list of fixed height whose lower edge fades while more follows. */
export function ScrollList(props: ScrollListProps) {
  const [list, overflows] = useOverflows<HTMLDivElement>();
  return (
    // The frame carries the focus ring (`ui.css`); the list inside is what scrolls and fades.
    <div className={joinClassNames(styles.scrollList, props.className)}>
      <div
        ref={list}
        role="group"
        aria-label={props.label}
        tabIndex={overflows ? 0 : undefined}
        className={styles.list}
        style={toCssVars({ "max-height": props.maxHeight })}
      >
        {props.children}
      </div>
    </div>
  );
}
