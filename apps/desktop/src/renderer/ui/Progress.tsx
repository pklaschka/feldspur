/**
 * Progress bar (DESIGN.md, “Rückmeldung”): how far something that takes time has come. It is the platform's own
 * `<progress>`, so screen readers get value and name without extra roles.
 */
import { joinClassNames } from "./cx.ts";
import styles from "./Progress.module.css";

/** Properties of `Progress`. */
export interface ProgressProps {
  /** Name for screen readers: what is in progress. */
  label: string;
  /** How far, from 0 to 1. Without a value the bar says “running, no telling how long” and moves on its own. */
  value?: number;
  className?: string;
}

/**
 * A slim bar that fills from the start: how far a running operation (collecting, writing the output) has come. Without
 * a value it shows that something runs without saying how far.
 */
export function Progress(props: ProgressProps) {
  return (
    <progress
      aria-label={props.label}
      className={joinClassNames(styles.progress, props.className)}
      max={1}
      value={props.value === undefined ? undefined : Math.min(1, Math.max(0, props.value))}
    />
  );
}
