import type { ReactNode } from "react";
import { Icon } from "../Icon.tsx";
import styles from "./Disclosure.module.css";

/** Properties of `Disclosure`. */
export interface DisclosureProps {
  /** What the folded part is about; always visible, a press on it unfolds. */
  label: ReactNode;
  /** A few words at the end of the line that say how things stand inside, so one need not unfold to know. */
  summary?: ReactNode;
  /** The part that unfolds. */
  children: ReactNode;
}

/**
 * A line that unfolds what lies below it: details one seldom needs, with a few words in the line that say how they
 * stand. The browser's `<details>`: it brings the keyboard, the state for a screen reader and the search in the page.
 */
export function Disclosure({ label, summary, children }: DisclosureProps) {
  return (
    <details className={styles.disclosure}>
      <summary className={styles.line}>
        <Icon name="chevron" className={styles.chevron} />
        {/* plain: one element, so the gap of the line does not part what `label` brings along */}
        <span className={styles.label}>{label}</span>
        {summary !== undefined && <small className={styles.summary}>{summary}</small>}
      </summary>
      <div className={styles.content}>{children}</div>
    </details>
  );
}
