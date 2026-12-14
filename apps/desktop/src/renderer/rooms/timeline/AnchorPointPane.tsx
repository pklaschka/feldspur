import type { ReactNode } from "react";
import styles from "./AnchorPointPane.module.css";

/** Properties of `AnchorPointPane`. */
export interface AnchorPointPaneProps {
  /** The pane's place in the flow, shown in front of its heading. */
  number: 1 | 2;
  heading: ReactNode;
  /** Choices above the file, such as which recording to search. */
  controls?: ReactNode;
  /** The file in which the point is picked, with what belongs below it. */
  file: ReactNode;
  /** What the file says about the time at the point: a quiet line, the time (`AnchorPointTime`), a hint. */
  timeAtPoint: ReactNode;
}

/**
 * The frame of the two panes of “Anker setzen” (`DeviceClockPointPane`, `ReferencePointPane`): a numbered heading,
 * below it the file on the left and what it says about the time at the point on the right. Without a file, the time at the point stands alone.
 */
export function AnchorPointPane({ number, heading, controls, file, timeAtPoint }: AnchorPointPaneProps) {
  return (
    <section className={styles.anchorPointPane}>
      <h3 className={styles.heading}>
        <span className={styles.number}>{number}</span>
        {heading}
      </h3>
      {controls && <div className={styles.controls}>{controls}</div>}
      <div className={styles.body}>
        {file && <div className={styles.file}>{file}</div>}
        <p className={styles.timeAtPoint}>{timeAtPoint}</p>
      </div>
    </section>
  );
}

/** The time a file says at its point, set large within `timeAtPoint` of an `AnchorPointPane`. */
export function AnchorPointTime({ plainTimeString }: { plainTimeString: string }) {
  return <b className={styles.time}>{plainTimeString}</b>;
}
