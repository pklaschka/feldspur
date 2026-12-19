import { Plural, Trans } from "@lingui/react/macro";
import { useEffect, useRef } from "react";
import styles from "./TimelineDoneSummary.module.css";

/**
 * What the head of the task panel says once every clock is synced, in the place of the search for suggestions:
 * “Die Zeitachse steht.” and how many clocks were synced (design `zeitachse-fertig`). The design counts the diary's
 * scanned pages and the decisions as well; the room does not have those tasks, so the summary counts only clocks.
 *
 * @param props.syncedClockCount How many clocks are synced to the reference clock (`countSyncedDeviceClocks`).
 * @param props.takesLostFocus Whether the summary takes the focus if it was lost as the summary appeared: the search
 *   it replaces had it (after “Alle eindeutigen übernehmen”). Not when the room opens with every clock synced.
 */
export function TimelineDoneSummary(props: { syncedClockCount: number; takesLostFocus: boolean }) {
  const { syncedClockCount, takesLostFocus } = props;
  const summary = useRef<HTMLParagraphElement>(null);
  // The focused button went away with the tools in the same commit, so the focus fell back to the page.
  useEffect(() => {
    if (takesLostFocus && document.activeElement === document.body) summary.current?.focus();
  }, [takesLostFocus]);
  return (
    <p ref={summary} tabIndex={-1} className={styles.timelineDoneSummary}>
      <strong className={styles.headline}>
        <Trans comment="In the head of the task panel once every clock of the session is synced">
          Die Zeitachse steht.
        </Trans>
      </strong>{" "}
      <span className={styles.detail}>
        <Plural
          comment="After “Die Zeitachse steht.” in the head of the task panel: how many clocks are synced"
          value={syncedClockCount}
          one="# Uhr abgeglichen."
          other="# Uhren abgeglichen."
        />
      </span>
    </p>
  );
}
