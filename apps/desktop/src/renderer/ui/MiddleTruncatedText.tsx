/**
 * Text on one line that is cut in its middle where it does not fit: “PXL_2026…2412.mp4”. For names whose end tells
 * them apart, such as file names with a running number and an extension. The stylesheet alone can only cut the start in
 * a box of its own, and what is left over behind its last whole character then looks like a space in the name; so the
 * cut is measured (`truncateMiddle.ts`). The whole text stands in the page, unseen but for screen readers and as the
 * measure; what is seen is drawn over it.
 */
import { useLayoutEffect, useRef, useState } from "react";
import { cx } from "./cx.ts";
import { ELLIPSIS, truncateMiddle } from "./truncateMiddle.ts";
import styles from "./MiddleTruncatedText.module.css";

/** Properties of `MiddleTruncatedText`. */
export interface MiddleTruncatedTextProps {
  /** The whole text. */
  text: string;
  /**
   * Whether the browser's own tooltip shows the whole text to the pointer; on by default. Off where the control around
   * it carries a `Tooltip`, or two would appear.
   */
  offersNativeTooltip?: boolean;
  className?: string;
}

/**
 * A text on one line, cut in its middle with “…” where its place is too narrow; its start and its last characters
 * (with the file extension, if it has one) stay readable. It takes the width it is given: in a flex row give it
 * `min-inline-size: 0` through `className`, or it keeps the width of its text. The whole text is its content for
 * screen readers and stands in the browser's own tooltip for the pointer; where the keyboard needs it too, the control
 * around it carries a `Tooltip`, and `offersNativeTooltip` is off.
 */
export function MiddleTruncatedText(props: MiddleTruncatedTextProps) {
  const { place, wholeText, ellipsis, seenText } = useSeenText(props.text);
  return (
    // plain: a part of a name on one line; the element around it says what the name is
    <span
      ref={place}
      className={cx(styles.middleTruncatedText, props.className)}
      title={(props.offersNativeTooltip ?? true) ? props.text : undefined}
    >
      {/* plain: the same text, measured and read out */}
      <span ref={wholeText} className={styles.wholeText}>
        {props.text}
      </span>
      <span className={styles.seenText} data-text={seenText} aria-hidden="true" />
      <span ref={ellipsis} className={styles.measuredEllipsis} data-text={ELLIPSIS} aria-hidden="true" />
    </span>
  );
}

/** What of the text is seen at the width its place has now, and the refs for the elements this is measured on. */
function useSeenText(text: string) {
  const place = useRef<HTMLSpanElement>(null);
  const wholeText = useRef<HTMLSpanElement>(null);
  const ellipsis = useRef<HTMLSpanElement>(null);
  const [seenText, setSeenText] = useState(text);
  // Measures the text in the page before it is seen, and again when its place or its font changes the size.
  useLayoutEffect(() => {
    const placeElement = place.current!;
    const wholeTextElement = wholeText.current!;
    const ellipsisElement = ellipsis.current!;
    const measure = () =>
      setSeenText(
        truncateMiddle(text, {
          availableWidthPx: placeElement.getBoundingClientRect().width,
          ellipsisWidthPx: ellipsisElement.getBoundingClientRect().width,
          getPartWidthPx: (startIndex, endIndex) => getTextPartWidthPx(wholeTextElement, startIndex, endIndex),
        }),
      );
    measure();
    const resizeObserver = new ResizeObserver(measure);
    resizeObserver.observe(placeElement);
    resizeObserver.observe(wholeTextElement);
    return () => resizeObserver.disconnect();
  }, [text]);
  return { place, wholeText, ellipsis, seenText };
}

/** How wide a part of an element's text is drawn; 0 for an empty text, for which React puts no text node into the page. */
function getTextPartWidthPx(element: HTMLElement, startIndex: number, endIndex: number): number {
  const textNode = element.firstChild;
  if (!textNode) return 0;
  const range = document.createRange();
  range.setStart(textNode, startIndex);
  range.setEnd(textNode, endIndex);
  return range.getBoundingClientRect().width;
}
