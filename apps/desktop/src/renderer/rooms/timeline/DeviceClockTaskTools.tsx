/**
 * What the task “Uhren” puts into the head of the task panel between the tabs and the help: its tools, or the summary
 * once all three tasks of the room are done. `TaskPanelTools` is a part of `DeviceClockTaskTools` and stands here with
 * it.
 */
import { useRef, useState } from "react";
import type { SessionView } from "../../../shared/api.ts";
import { AnalysisSearch } from "./AnalysisSearch.tsx";
import { ClearProposalsButton } from "./ClearProposalsButton.tsx";
import { TimelineDoneSummary } from "./TimelineDoneSummary.tsx";
import { getTimelineDoneCounts } from "./timelineProgress.ts";
import type { useAnalysis } from "./useAnalysis.ts";
import styles from "./DeviceClockTaskTools.module.css";

/**
 * What stands in the head of the task panel between the tabs and the help: the tools (`TaskPanelTools`), or, once all
 * three tasks of the room are done (`isTimelineWorkDone`), “Die Zeitachse steht.” (`TimelineDoneSummary`). The summary
 * takes the focus of the search it replaces, but not when the head showed it from the start (the room opened so, or a
 * flow closed into it).
 */
export function DeviceClockTaskTools(props: {
  sessionView: SessionView;
  analysis: ReturnType<typeof useAnalysis>;
  /** Whether all three tasks are done and no search runs. */
  isDone: boolean;
  /** Notes which devices' suggestions “Alle eindeutigen übernehmen” just accepted. */
  onProposalsAccepted: (deviceIds: readonly string[]) => void;
}) {
  const { sessionView, isDone } = props;
  const [wasDoneOnMount] = useState(isDone);
  return isDone ? (
    <TimelineDoneSummary doneCounts={getTimelineDoneCounts(sessionView)} takesLostFocus={!wasDoneOnMount} />
  ) : (
    <TaskPanelTools
      sessionView={sessionView}
      analysis={props.analysis}
      onProposalsAccepted={props.onProposalsAccepted}
    />
  );
}

/**
 * The tools in the head of the task panel: “Alle eindeutigen übernehmen” while two clear suggestions wait, and the
 * search for suggestions. They push help and folding to the right end of the head.
 */
function TaskPanelTools(props: {
  sessionView: SessionView;
  /** The search for suggestions: its current run and how to start and cancel it. */
  analysis: ReturnType<typeof useAnalysis>;
  /** Notes which devices' suggestions “Alle eindeutigen übernehmen” just accepted. */
  onProposalsAccepted: (deviceIds: readonly string[]) => void;
}) {
  const { sessionView, analysis } = props;
  const toolsRef = useRef<HTMLSpanElement>(null);
  // “Alle eindeutigen übernehmen” goes away once it has done its work. The focus on it moves on to the search's button
  // (or “Abbrechen” while a search runs): the last button among the tools.
  const focusSearch = () => {
    const toolButtons = toolsRef.current?.querySelectorAll("button");
    const searchButton = toolButtons?.item(toolButtons.length - 1);
    searchButton?.focus();
  };
  return (
    <span ref={toolsRef} className={styles.deviceClockTaskTools}>
      <ClearProposalsButton
        sessionView={sessionView}
        onProposalsAccepted={props.onProposalsAccepted}
        onFocusLeaving={focusSearch}
      />
      <AnalysisSearch
        sessionId={sessionView.session.id}
        currentRun={analysis.currentRun}
        onStart={analysis.start}
        onCancel={analysis.cancel}
      />
    </span>
  );
}
