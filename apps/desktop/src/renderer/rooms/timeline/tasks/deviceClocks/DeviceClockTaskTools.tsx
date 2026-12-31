import { useRef } from "react";
import type { SessionView } from "../../../../../shared/api/index.ts";
import { AnalysisSearch } from "./AnalysisSearch.tsx";
import { ClearProposalsButton } from "./ClearProposalsButton.tsx";
import { StereoPairCheckHeader } from "./stereoPairCheck/index.ts";
import { timeline } from "../../store.ts";
import { useAnalysis } from "./useAnalysis.ts";
import styles from "./DeviceClockTaskTools.module.css";

/**
 * What the task “Uhren” puts into the head of the task panel between the tabs and the help: the tools of the table of
 * clocks, or, while a suggestion or a set anchor is listened to in its place, the title “Zur Kontrolle anhören”.
 */
export function DeviceClockTaskTools(props: { sessionView: SessionView; isFlowShown: boolean }) {
  return props.isFlowShown ? <StereoPairCheckHeader /> : <DeviceClockTableTools sessionView={props.sessionView} />;
}

/**
 * “Alle eindeutigen übernehmen” while two clear suggestions wait, and the search for suggestions, which stays once every
 * clock is synced (a clock may be measured again). They push help and folding to the right end of the head.
 */
function DeviceClockTableTools({ sessionView }: { sessionView: SessionView }) {
  const analysis = useAnalysis(sessionView.session.id);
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
        onProposalsAccepted={(deviceIds) => timeline.send({ type: "setJustSyncedDevices", deviceIds })}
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
