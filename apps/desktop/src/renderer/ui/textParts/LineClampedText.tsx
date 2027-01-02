/**
 * Text over several lines that is cut after a given number of them and ends in “…”: the description below a picture
 * in the lightbox, the place where a search hit was found.
 *
 * Why it is a component: CSS has no property for this that the app's Chromium supports under its standard name, so the
 * three declarations that do work, and the reason for them, are kept in one place (`LineClampedText.module.css`).
 *
 * How it works: `display: -webkit-box` with `-webkit-box-orient: vertical` makes the element an old flexbox whose
 * lines are counted, `-webkit-line-clamp` gives the count, and `overflow: hidden` hides the rest. The browser then
 * draws “…” at the end of the last line shown.
 *
 * Level of support (tested in Electron 45.3.2, Chrome 156): the unprefixed `line-clamp`, `max-lines`, `block-ellipsis`
 * and `continue` are not supported. `-webkit-line-clamp` together with `display: -webkit-box` works, and CSS Overflow
 * specifies exactly this pair as compatibility behaviour, so it does not go away. The `lh` unit works too
 * (`max-block-size: 3lh`), but it only cuts and draws no “…”.
 *
 * When to replace it with what: once Chromium ships the unprefixed `line-clamp`, that one declaration replaces the
 * three in the stylesheet, and the element may then be laid out in any way (`display` is free again).
 */
import type { ReactNode, Ref } from "react";
import { cx } from "../cx.ts";
import { toCSSVars } from "../cssVars.ts";
import styles from "./LineClampedText.module.css";

/** Properties of `LineClampedText`. */
export interface LineClampedTextProps {
  /** How many lines are shown at most, from 1; anything beyond them is cut, with “…” at the end of the last. */
  maxLineCount: number;
  /** Whether the text is a paragraph of its own (`<p>`); otherwise it is a `<span>` within the text around it. */
  isParagraph?: boolean;
  /**
   * Class of the caller for face, color and place in its layout. It must not set `display`: the clamping needs its
   * own (see the head of the file).
   */
  className?: string;
  /** The element that holds the text, for example to find out whether it is cut off (`UnfoldableText`). */
  ref?: Ref<HTMLElement & HTMLParagraphElement>;
  /** The text, also with elements in it (a label in front, marked search words). */
  children: ReactNode;
}

/**
 * A text that takes as many lines as it needs up to `maxLineCount` and is cut after them, ending in “…”. It is as
 * wide as its place, so in a flex row or grid give it `min-inline-size: 0` through `className`. Screen readers and
 * the search of the page get the whole text; only what is drawn is cut. The head of the file says why this is a
 * component, how the clamping works and what will replace it.
 */
export function LineClampedText({ maxLineCount, isParagraph, className, ref, children }: LineClampedTextProps) {
  const TextElement = isParagraph ? "p" : "span";
  return (
    <TextElement
      ref={ref}
      className={cx(styles.lineClampedText, className)}
      style={toCSSVars({ "max-line-count": String(maxLineCount) })}
    >
      {children}
    </TextElement>
  );
}
