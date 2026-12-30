import styles from "./PathText.module.css";

/** Splits a path behind each of its separators, on every system: “/Volumes/”, “Feld/”, “Ton”. */
const BEHIND_PATH_SEPARATOR_PATTERN = /(?<=[/\\])/;

/**
 * The path of a folder or file (a `<code>`) as text that may stand on several lines: it breaks behind its separators,
 * so every folder's name stays whole, also one with hyphens; only a name that is longer than a line breaks inside. It
 * can be selected, to find the folder or file by hand.
 */
export function PathText(props: { path: string }) {
  return (
    <code className={styles.pathText}>
      {props.path.split(BEHIND_PATH_SEPARATOR_PATTERN).map((pathPart, partIndex) => (
        // plain: a piece of the path that stays on one line
        <span key={partIndex} className={styles.pathPart}>
          {pathPart}
        </span>
      ))}
    </code>
  );
}
