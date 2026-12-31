/**
 * Paths and file names as text that may stand on several lines, without a break in the middle of a name. Both show
 * the same `<code>`; they differ in where they may break and in the face.
 */
import { cx } from "../cx.ts";
import styles from "./PathAndFileNameText.module.css";

/** Splits a path behind each of its separators, on every system: “/Volumes/”, “Feld/”, “Ton”. */
const BEHIND_PATH_SEPARATOR_PATTERN = /(?<=[/\\])/;

/** Splits a file name behind each `_`, `-`, `.` and space: “PXL_”, “20260912_”, “103246390.”, “MP.”, “jpg”. */
const BEHIND_FILE_NAME_SEPARATOR_PATTERN = /(?<=[_\-. ])/;

/**
 * The path of a folder or file (a `<code>`) as text that may stand on several lines: it breaks behind its separators,
 * so every folder's name stays whole, also one with hyphens; only a name that is longer than a line breaks inside. It
 * can be selected, to find the folder or file by hand.
 */
export function PathText(props: { path: string }) {
  return <CodeWithUnbrokenParts unbrokenParts={props.path.split(BEHIND_PATH_SEPARATOR_PATTERN)} />;
}

/**
 * The name of a file (a `<code>`) as text that may stand on several lines: it breaks behind `_`, `-`, `.` and
 * spaces only, and never before its ending, so “PXL_20260912_103246390.MP.jpg” goes on as “103246390.MP.jpg” instead of
 * leaving a “g” on a line of its own. Only a piece that is longer than a line breaks inside. It stands in the face of
 * the text around it and can be selected, to find the file by hand.
 */
export function FileNameText(props: { fileName: string }) {
  return <CodeWithUnbrokenParts unbrokenParts={getUnbrokenFileNameParts(props.fileName)} className={styles.fileName} />;
}

/**
 * The pieces of a file name that each stay on one line, in order; together they are the name. The ending stays with
 * the piece before it (“MP.jpg”), a name without separators is one piece.
 */
export function getUnbrokenFileNameParts(fileName: string): string[] {
  const parts = fileName.split(BEHIND_FILE_NAME_SEPARATOR_PATTERN);
  const ending = parts.at(-1);
  const hasEnding = parts.length > 1 && parts.at(-2)!.endsWith(".");
  if (!hasEnding || ending === undefined) return parts;
  return [...parts.slice(0, -2), parts.at(-2)! + ending];
}

/**
 * A `<code>` that breaks between its parts and inside one only where the part is longer than a line.
 *
 * @param props.unbrokenParts The text in pieces, in order, each with the separator it ends with.
 */
function CodeWithUnbrokenParts(props: { unbrokenParts: string[]; className?: string }) {
  return (
    <code className={cx(styles.pathAndFileNameText, props.className)}>
      {props.unbrokenParts.map((part, partIndex) => (
        // plain: a piece of the path or file name that stays on one line
        <span key={partIndex} className={styles.unbrokenPart}>
          {part}
        </span>
      ))}
    </code>
  );
}
