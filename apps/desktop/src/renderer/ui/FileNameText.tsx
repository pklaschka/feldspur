import styles from "./FileNameText.module.css";

/** Splits a file name behind each `_`, `-`, `.` and space: “PXL_”, “20260912_”, “103246390.”, “MP.”, “jpg”. */
const BEHIND_FILE_NAME_SEPARATOR_PATTERN = /(?<=[_\-. ])/;

/**
 * The name of a file (a `<code>`) as text that may stand on several lines: it breaks behind `_`, `-`, `.` and
 * spaces only, and never before its ending, so “PXL_20260912_103246390.MP.jpg” goes on as “103246390.MP.jpg” instead of
 * leaving a “g” on a line of its own. Only a piece that is longer than a line breaks inside.
 */
export function FileNameText(props: { fileName: string }) {
  return (
    <code className={styles.fileNameText}>
      {getUnbrokenFileNameParts(props.fileName).map((fileNamePart, partIndex) => (
        // plain: a piece of the file name that stays on one line
        <span key={partIndex} className={styles.fileNamePart}>
          {fileNamePart}
        </span>
      ))}
    </code>
  );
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
