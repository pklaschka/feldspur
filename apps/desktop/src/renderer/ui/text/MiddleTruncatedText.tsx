/**
 * Text on one line that is cut in its middle where it does not fit: “PXL_2026…2412.mp4”. For names whose end tells
 * them apart, such as file names with a running number and an extension. The stylesheet alone can only cut the start in
 * a box of its own, and what is left over behind its last whole character then looks like a space in the name; so the
 * cut is measured (`truncateMiddle.ts`). The whole text stands in the page, unseen but for screen readers and as the
 * measure; what is seen is drawn over it.
 */
import { useLayoutEffect, useRef, useState } from "react";
import { cx } from "../cx.ts";
import { getCutTextTooltipProps } from "../overlays/SharedTooltip.tsx";
import { ELLIPSIS, truncateMiddle } from "./truncateMiddle.ts";
import styles from "./MiddleTruncatedText.module.css";

/** Properties of `MiddleTruncatedText`. */
export interface MiddleTruncatedTextProps {
  /** The whole text. */
  text: string;
  /**
   * Whether the keyboard reaches the text itself while it is cut, to see it whole in the tooltip. For a text outside
   * every control; inside a link or button, the focus of that control shows the tooltip.
   */
  isReachableByKeyboard?: boolean;
  /**
   * Whether the text is the name of a file, with or without its extension: then it is a `<code>`. It looks the same.
   */
  isFileName?: boolean;
  className?: string;
}

/**
 * A text on one line, cut in its middle with “…” where its place is too narrow; its start and its last characters
 * (with the file extension, if it has one) stay readable. It takes the width it is given: in a flex row give it
 * `min-inline-size: 0` through `className`, or it keeps the width of its text. The whole text is its content for
 * screen readers, once; while it is cut, the shared tooltip shows it whole (`SharedTooltip`) to the pointer and to the
 * keyboard at the control around it, or at the text itself (`isReachableByKeyboard`).
 */
export function MiddleTruncatedText(props: MiddleTruncatedTextProps) {
  const { place, wholeText, seenText } = useSeenText(props.text);
  const NameElement = props.isFileName ? "code" : "span";
  return (
    <NameElement
      ref={place}
      className={cx(styles.middleTruncatedText, props.className)}
      // eslint-disable-next-line jsx-a11y/no-noninteractive-tabindex -- what is cut must be readable with the keyboard too (WCAG 1.4.13); a text that fits is no stop
      tabIndex={props.isReachableByKeyboard && seenText !== props.text ? 0 : undefined}
      data-seen-text={seenText}
      data-ellipsis={ELLIPSIS}
      {...getCutTextTooltipProps(props.text)}
    >
      {/* plain: the same text, measured and read out */}
      <span ref={wholeText} className={styles.wholeText}>
        {props.text}
      </span>
    </NameElement>
  );
}

/** What of the text is seen at the width its place has now, and the refs for the elements this is measured on. */
function useSeenText(text: string) {
  const place = useRef<HTMLElement>(null);
  const wholeText = useRef<HTMLSpanElement>(null);
  const [seenText, setSeenText] = useState(text);
  // Measures the text in the page before it is seen, and again when its place or its font changes the size.
  useLayoutEffect(() => {
    const placeElement = place.current!;
    const wholeTextElement = wholeText.current!;
    const measure = () =>
      setSeenText(
        truncateMiddle(text, {
          availableWidthPx: placeElement.getBoundingClientRect().width,
          ellipsisWidthPx: getEllipsisWidthPx(placeElement),
          getPartWidthPx: (startIndex, endIndex) => getTextPartWidthPx(wholeTextElement, startIndex, endIndex),
        }),
      );
    measure();
    const resizeObserver = new ResizeObserver(measure);
    resizeObserver.observe(placeElement);
    resizeObserver.observe(wholeTextElement);
    return () => resizeObserver.disconnect();
  }, [text]);
  return { place, wholeText, seenText };
}

/** How wide “…” is drawn in the element, measured on its `::after` (`MiddleTruncatedText.module.css`). */
function getEllipsisWidthPx(placeElement: HTMLElement): number {
  return Number.parseFloat(getComputedStyle(placeElement, "::after").width);
}

/**
 * How wide a part of an element's text is drawn; 0 for an empty text, for which React puts no text node into the page.
 */
function getTextPartWidthPx(element: HTMLElement, startIndex: number, endIndex: number): number {
  const textNode = element.firstChild;
  if (!textNode) return 0;
  const range = document.createRange();
  range.setStart(textNode, startIndex);
  range.setEnd(textNode, endIndex);
  return range.getBoundingClientRect().width;
}
