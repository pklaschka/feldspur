import styles from "./ConflictSign.module.css";

/**
 * The round sign “≠” of an open contradiction between two pieces of time evidence, as the time axis hangs it at the
 * file concerned and as the legend shows it under “Widerspruch”. It is a picture only: whoever shows it says in words
 * beside it, or in the name of what it hangs at, that there is a contradiction.
 */
export function ConflictSign() {
  return <i className={styles.conflictSign} aria-hidden="true" />;
}
