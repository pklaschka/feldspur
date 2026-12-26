import { Plural, Trans } from "@lingui/react/macro";
import { useEffect, useRef } from "react";
import type { TimelineDoneCounts } from "./timelineProgress.ts";
import styles from "./TimelineDoneSummary.module.css";

/**
 * What the head of the task panel says once all three tasks of the room are done (`isTimelineWorkDone`), in the place
 * of the search for suggestions: “Die Zeitachse steht.” and what each task got done, “3 Uhren abgeglichen, 6
 * Scanseiten eingeordnet, 5 Punkte entschieden.” (design `zeitachse-fertig`).
 *
 * @param props.doneCounts What the tasks got done (`getTimelineDoneCounts`).
 * @param props.takesLostFocus Whether the summary takes the focus if it was lost as the summary appeared: the search
 *   it replaces had it (after “Alle eindeutigen übernehmen”). Not when the room opens with all done.
 */
export function TimelineDoneSummary(props: { doneCounts: TimelineDoneCounts; takesLostFocus: boolean }) {
  const { takesLostFocus } = props;
  const { syncedClockCount, doneScanPageCount, decidedDecisionPointCount } = props.doneCounts;
  const summary = useRef<HTMLParagraphElement>(null);
  // The focused button went away with the tools in the same commit, so the focus fell back to the page.
  useEffect(() => {
    if (takesLostFocus && document.activeElement === document.body) summary.current?.focus();
  }, [takesLostFocus]);
  return (
    <p ref={summary} tabIndex={-1} className={styles.timelineDoneSummary} data-timeline-done>
      <strong className={styles.headline}>
        <Trans comment="In the head of the task panel once all three tasks of the room “Zeitachse” are done">
          Die Zeitachse steht.
        </Trans>
      </strong>{" "}
      <small className={styles.detail}>
        <Plural
          comment="After “Die Zeitachse steht.”: how many clocks are synced; followed by the scan pages and the decisions"
          value={syncedClockCount}
          one="# Uhr abgeglichen,"
          other="# Uhren abgeglichen,"
        />{" "}
        <Plural
          comment="After “Die Zeitachse steht. 3 Uhren abgeglichen,”: how many scan pages of the diary are sorted"
          value={doneScanPageCount}
          one="# Scanseite eingeordnet,"
          other="# Scanseiten eingeordnet,"
        />{" "}
        <Plural
          comment="Last part after “Die Zeitachse steht.”: how many decision points the researcher decided"
          value={decidedDecisionPointCount}
          one="# Punkt entschieden."
          other="# Punkte entschieden."
        />
      </small>
    </p>
  );
}
