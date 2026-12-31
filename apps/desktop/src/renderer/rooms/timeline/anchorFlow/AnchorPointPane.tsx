import type { ReactNode } from "react";
import { ANCHOR_POINT_KINDS, type AnchorPointKind } from "../anchors/anchorPoints.ts";
import styles from "./AnchorPointPane.module.css";

/** Properties of `AnchorPointPane`. */
export interface AnchorPointPaneProps {
  /** The point the pane picks; the number of its step in the flow (“Schritt 2”) stands in front of the heading. */
  anchorPointKind: AnchorPointKind;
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
 * below it the file on the left and what it says about the time at the point on the right. Without a file, the time
 * at the point stands alone.
 */
export function AnchorPointPane({ anchorPointKind, heading, controls, file, timeAtPoint }: AnchorPointPaneProps) {
  return (
    <section className={styles.anchorPointPane}>
      <h3 className={styles.heading}>
        {/* plain: the number of the step, part of the heading; it only steps back behind the words */}
        <span className={styles.stepNumber}>{ANCHOR_POINT_KINDS[anchorPointKind].stepNumber}</span>
        {heading}
      </h3>
      {controls && <div className={styles.controls}>{controls}</div>}
      <div className={styles.body}>
        {file && (
          // plain: `file` is a picture or a waveform with its controls, not text
          <div className={styles.file}>{file}</div>
        )}
        <p className={styles.timeAtPoint}>{timeAtPoint}</p>
      </div>
    </section>
  );
}

/** The time a file says at its point, set large within `timeAtPoint` of an `AnchorPointPane`. */
export function AnchorPointTime({ plainTimeString }: { plainTimeString: string }) {
  return (
    <time className={styles.time} dateTime={plainTimeString}>
      {plainTimeString}
    </time>
  );
}
