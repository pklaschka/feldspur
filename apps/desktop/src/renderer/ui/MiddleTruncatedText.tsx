/**
 * Text on one line that is cut in its middle where it does not fit: “PXL_2026…2412.mp4”. For names whose end tells
 * them apart, such as file names with a running number and an extension. Built as the platform has it (Modern Web
 * Guidance, “single-line-overflow”, keeping the end visible): a start that may be cut with an ellipsis and an end that
 * never is, side by side. As text these two would be read out and copied as two blocks (“ZOOM 0001”), so they are
 * drawn by the stylesheet and hidden from screen readers; the whole text stands in the page once, hidden from view.
 */
import { cx } from "./cx.ts";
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

/** How many characters of the end always stay, before a file extension if the text has one: “…2412” or “…2412.mp4”. */
const KEPT_END_CHARACTER_COUNT = 4;

/**
 * How many characters the start must have for a text to be cut in its middle. A shorter text (“C0003.MP4”) is cut at
 * its end as usual: of a start of one or two characters nothing would stay but the ellipsis, or not even that.
 */
const MIN_CUT_START_CHARACTER_COUNT = 4;

/** A file extension at the end of a text: a dot and up to five letters or digits. */
const FILE_EXTENSION_PATTERN = /\.[A-Za-z0-9]{1,5}$/;

/**
 * A text on one line, cut in its middle with “…” where its place is too narrow; its start and its last characters
 * (with the file extension, if it has one) stay readable; a short text is cut at its end. It takes the width it is
 * given: in a flex row give it `min-inline-size: 0` through `className`, or it keeps the width of its text. The whole
 * text is its content for screen readers and stands in the browser's own tooltip for the pointer; where the keyboard
 * needs it too, the control around it carries a `Tooltip`, and `offersNativeTooltip` is off.
 */
export function MiddleTruncatedText(props: MiddleTruncatedTextProps) {
  const keptEndStartIndex = getKeptEndStartIndex(props.text);
  return (
    // plain: a part of a name on one line; the element around it says what the name is
    <span
      className={cx(styles.middleTruncatedText, props.className)}
      title={(props.offersNativeTooltip ?? true) ? props.text : undefined}
    >
      <span data-visually-hidden>{props.text}</span>
      <span className={styles.cutStart} data-text={props.text.slice(0, keptEndStartIndex)} aria-hidden="true" />
      <span className={styles.keptEnd} data-text={props.text.slice(keptEndStartIndex)} aria-hidden="true" />
    </span>
  );
}

/**
 * Where the end that always stays begins, as an index into the text: `KEPT_END_CHARACTER_COUNT` characters before
 * the file extension, or before the end of a text without one. The end of the text itself (nothing always stays) for a
 * text whose start would be shorter than `MIN_CUT_START_CHARACTER_COUNT`.
 */
function getKeptEndStartIndex(text: string): number {
  const fileExtensionLength = FILE_EXTENSION_PATTERN.exec(text)?.[0].length ?? 0;
  const keptEndStartIndex = text.length - fileExtensionLength - KEPT_END_CHARACTER_COUNT;
  return keptEndStartIndex < MIN_CUT_START_CHARACTER_COUNT ? text.length : keptEndStartIndex;
}
