import { plural } from "@lingui/core/macro";
import { Trans, useLingui } from "@lingui/react/macro";
import { useEffect, useRef } from "react";
import type { TimelineDoneCounts } from "./timelineProgress.ts";
import styles from "./TimelineDoneSummary.module.css";

/**
 * What the head of the task panel says once all three tasks of the room are done (`isTimelineWorkDone`), in the place
 * of the search for suggestions: “Die Zeitachse steht.” and what each task got done, “3 Uhren abgeglichen, 6
 * Scanseiten eingeordnet, 5 Punkte entschieden.” (design `zeitachse-fertig`). A task that had nothing to do is not
 * named: a session without a diary says nothing of scan pages, and one where nothing was to do says the headline only.
 *
 * @param props.doneCounts What the tasks got done (`getTimelineDoneCounts`).
 * @param props.takesLostFocus Whether the summary takes the focus if it was lost as the summary appeared: the search
 *   it replaces had it (after “Alle eindeutigen übernehmen”). Not when the room opens with all done.
 */
export function TimelineDoneSummary(props: { doneCounts: TimelineDoneCounts; takesLostFocus: boolean }) {
  const { takesLostFocus } = props;
  const doneWorkSentence = useDoneWorkSentence(props.doneCounts);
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
      </strong>
      {doneWorkSentence && " "}
      {doneWorkSentence && <small className={styles.detail}>{doneWorkSentence}</small>}
    </p>
  );
}

/**
 * What the tasks got done, as the sentence after the headline: “3 Uhren abgeglichen, 5 Punkte entschieden.” Only the
 * tasks that got something done are named, in the order of the tabs.
 *
 * @returns `null` when no task got anything done (a session with the reference clock only, say).
 */
function useDoneWorkSentence(doneCounts: TimelineDoneCounts): string | null {
  const { t } = useLingui();
  const { syncedClockCount, doneScanPageCount, decidedDecisionPointCount } = doneCounts;
  const doneWorkParts = [
    syncedClockCount > 0 &&
      t({
        comment:
          "First part of the sentence after “Die Zeitachse steht.”, a list separated by commas: how many clocks are synced. No punctuation at the end.",
        message: plural(syncedClockCount, { one: "# Uhr abgeglichen", other: "# Uhren abgeglichen" }),
      }),
    doneScanPageCount > 0 &&
      t({
        comment:
          "Part of the sentence after “Die Zeitachse steht.”, a list separated by commas, as in “3 Uhren abgeglichen, 6 Scanseiten eingeordnet”: how many scan pages of the diary are sorted. No punctuation at the end.",
        message: plural(doneScanPageCount, { one: "# Scanseite eingeordnet", other: "# Scanseiten eingeordnet" }),
      }),
    decidedDecisionPointCount > 0 &&
      t({
        comment:
          "Part of the sentence after “Die Zeitachse steht.”, a list separated by commas, as in “3 Uhren abgeglichen, 5 Punkte entschieden”: how many decision points the researcher decided. No punctuation at the end.",
        message: plural(decidedDecisionPointCount, { one: "# Punkt entschieden", other: "# Punkte entschieden" }),
      }),
  ].filter((doneWorkPart) => doneWorkPart !== false);
  if (doneWorkParts.length === 0) return null;
  return `${doneWorkParts.join(", ")}.`;
}
