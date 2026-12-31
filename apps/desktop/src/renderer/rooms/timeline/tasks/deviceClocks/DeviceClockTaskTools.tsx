import { useRef } from "react";
import type { SessionView } from "../../../../../shared/api/index.ts";
import { AnalysisSearch } from "./AnalysisSearch.tsx";
import { ClearProposalsButton } from "./ClearProposalsButton.tsx";
import type { useAnalysis } from "./useAnalysis.ts";
import styles from "./DeviceClockTaskTools.module.css";

/**
 * What the task “Uhren” puts into the head of the task panel between the tabs and the help: “Alle eindeutigen
 * übernehmen” while two clear suggestions wait, and the search for suggestions, which stays once every clock is synced
 * (a clock may be measured anew). They push help and folding to the right end of the head.
 */
export function DeviceClockTaskTools(props: {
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
