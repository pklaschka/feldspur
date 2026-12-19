import { Trans, useLingui } from "@lingui/react/macro";
import { useEffect, useId, useRef, useState } from "react";
import type { SessionView } from "../../../shared/api.ts";
import { ErrorNote } from "../../errors/index.ts";
import { LinkButton } from "../../ui/index.ts";
import { AnalysisSearch } from "./AnalysisSearch.tsx";
import { AnchorCheckFlow } from "./AnchorCheckFlow.tsx";
import { AnchorFlow } from "./AnchorFlow.tsx";
import { AnchorRefinementFlow } from "./AnchorRefinementFlow.tsx";
import { ClearProposalsButton } from "./ClearProposalsButton.tsx";
import { countOpenDeviceClocks, countSyncedDeviceClocks, isEveryDeviceClockSynced } from "./deviceClockProgress.ts";
import { DeviceClockTable, type DeviceClockTableProps } from "./DeviceClockTable.tsx";
import { ProposalCheckFlow } from "./ProposalCheckFlow.tsx";
import { TaskPanelHeader } from "./TaskPanelHeader.tsx";
import { TimelineDoneSummary } from "./TimelineDoneSummary.tsx";
import { timeline } from "./store.ts";
import { useAnalysis } from "./useAnalysis.ts";
import { useAnchorCheck } from "./useAnchorCheck.ts";
import { useAnchorFlowDevice } from "./useAnchorFlowDevice.ts";
import { useAnchorRefinement } from "./useAnchorRefinement.ts";
import { useProposalCheck } from "./useProposalCheck.ts";
import styles from "./TaskPanel.module.css";

const setJustSyncedDevices = (deviceIds: readonly string[]) =>
  timeline.send({ type: "setJustSyncedDevices", deviceIds });

/**
 * The task panel below the tracks: a sheet whose head offers the room's tasks as tabs (“Uhren”, “Tagebuch”, “Zu
 * entscheiden”), “Vorschläge aus den Tonspuren suchen” (`AnalysisSearch`), “Wie funktioniert das?” and a button that
 * folds the sheet to its head. Below the head a sentence says what the task is about, then what went wrong in the
 * last search, if anything, then the task itself: for “Uhren” the table of clocks. The count on “Uhren” is the
 * number of clocks that still wait for a sync. Once every clock is synced, the head says “Die Zeitachse steht.” in
 * the place of the search, and the sentence above the table goes. While a suggestion is listened to (“Anhören” in its row), the pane
 * `ProposalCheckFlow` takes the place of the task and the head says “Zur Kontrolle anhören”; “Uhren” leads back. A
 * set anchor is listened to in the same place (`AnchorCheckFlow`, from the anchor's card or its device's menu). While
 * an anchor is set (“Anker setzen” in a row), `AnchorFlow` takes the place of head and task, and so does
 * `AnchorRefinementFlow` while an anchor is finely aligned (“Fein abgleichen”).
 */
export function TaskPanel({ sessionView }: { sessionView: SessionView }) {
  const { t } = useLingui();
  const justSyncedDeviceIds = timeline.useValue((state) => state.justSyncedDeviceIds);
  const anchorFlowDevice = useAnchorFlowDevice(sessionView);
  const anchorRefinement = useAnchorRefinement(sessionView);
  // Leaving the room ends a flow: coming back shows the task, nothing sounds.
  // It forgets the clocks that were just synced as well.
  useEffect(
    () => () => {
      timeline.send({ type: "endFlow" });
      setJustSyncedDevices([]);
    },
    [],
  );
  // Still known after the flow closed: the device's row takes the focus as the table comes back.
  const [lastAnchorFlowDeviceId, setLastAnchorFlowDeviceId] = useState<string | null>(null);
  if (anchorFlowDevice && anchorFlowDevice.id !== lastAnchorFlowDeviceId)
    setLastAnchorFlowDeviceId(anchorFlowDevice.id);
  return (
    <section
      className={styles.taskPanel}
      aria-label={t({
        comment: "Name of the region below the time axis in which the room's tasks are worked through",
        message: "Arbeitsbereich",
      })}
    >
      {anchorRefinement ? (
        <AnchorRefinementFlow
          key={anchorRefinement.anchorId}
          sessionView={sessionView}
          anchorRefinement={anchorRefinement}
          onClose={(isRefined) => {
            if (isRefined) setJustSyncedDevices([anchorRefinement.device.id]);
            setLastAnchorFlowDeviceId(anchorRefinement.device.id);
            timeline.send({ type: "endFlow" });
          }}
        />
      ) : anchorFlowDevice ? (
        <AnchorFlow
          key={anchorFlowDevice.id}
          sessionView={sessionView}
          device={anchorFlowDevice}
          onClose={(isAnchorSet) => {
            if (isAnchorSet) setJustSyncedDevices([anchorFlowDevice.id]);
            timeline.send({ type: "endFlow" });
          }}
        />
      ) : (
        <TaskWithHeader
          sessionView={sessionView}
          justSyncedDeviceIds={justSyncedDeviceIds}
          onDevicesSynced={setJustSyncedDevices}
          lastAnchorFlowDeviceId={lastAnchorFlowDeviceId}
        />
      )}
    </section>
  );
}

/**
 * The head of the task panel with the task below it, or, while a suggestion or a set anchor is listened to, with
 * the pane `ProposalCheckFlow` or `AnchorCheckFlow` in the task's place.
 */
function TaskWithHeader(props: {
  sessionView: SessionView;
  justSyncedDeviceIds: readonly string[];
  /** Notes which devices' clocks were just synced by accepting their suggestions. */
  onDevicesSynced: (deviceIds: readonly string[]) => void;
  /**
   * The device “Anker setzen” or “Feinabgleich” was last open for here, whether the anchor was set or not; its row
   * takes the focus if the focus went with that flow. Those flows take the place of this component, so a pane listened
   * to since it came back is newer and goes first.
   */
  lastAnchorFlowDeviceId: string | null;
}) {
  const { sessionView, justSyncedDeviceIds, onDevicesSynced, lastAnchorFlowDeviceId } = props;
  const bodyId = useId();
  const isCollapsed = timeline.useValue((state) => state.isTaskPanelCollapsed);
  const analysis = useAnalysis(sessionView.session.id);
  // Once every clock is synced, the head says so in the place of the search, unless a search still runs.
  const isDone = isEveryDeviceClockSynced(sessionView) && analysis.currentRun === null;
  // The suggestion or the set anchor that is listened to takes the place of the task.
  const proposalCheck = useProposalCheck(sessionView, (deviceId) => onDevicesSynced([deviceId]));
  const anchorCheck = useAnchorCheck(sessionView);
  const { listenedProposal } = proposalCheck;
  const { listenedAnchor } = anchorCheck;
  // The device of the pane that was open last, whichever of the two it was: its row takes the focus as the table comes
  // back, if the focus went with the pane. Kept apart from the store: still known once what the pane was about is gone.
  const listenedDeviceId = listenedProposal?.proposal.deviceId ?? listenedAnchor?.device.id ?? null;
  const [lastListenedDeviceId, setLastListenedDeviceId] = useState<string | null>(null);
  if (listenedDeviceId !== null && listenedDeviceId !== lastListenedDeviceId) setLastListenedDeviceId(listenedDeviceId);
  const showClocks = listenedProposal ? () => proposalCheck.close(false) : listenedAnchor ? anchorCheck.close : null;
  return (
    <>
      <TaskPanelHeader
        openClockCount={countOpenDeviceClocks(sessionView)}
        isCollapsed={isCollapsed}
        bodyId={bodyId}
        onShowClocks={showClocks}
        tools={
          <TaskPanelHeaderTools
            sessionView={sessionView}
            analysis={analysis}
            isDone={isDone}
            onProposalsAccepted={onDevicesSynced}
          />
        }
      />
      <div id={bodyId} hidden={isCollapsed}>
        {listenedProposal ? (
          <ProposalCheckFlow
            key={listenedProposal.proposal.anchorId}
            sessionView={sessionView}
            {...listenedProposal}
            onClose={proposalCheck.close}
          />
        ) : listenedAnchor ? (
          <AnchorCheckFlow key={listenedAnchor.anchorId} listenedAnchor={listenedAnchor} onClose={anchorCheck.close} />
        ) : (
          <DeviceClockTask
            sessionView={sessionView}
            analysis={analysis}
            isDone={isDone}
            justSyncedDeviceIds={justSyncedDeviceIds}
            onProposalsAccepted={onDevicesSynced}
            initialFocusDeviceId={lastListenedDeviceId ?? lastAnchorFlowDeviceId}
          />
        )}
      </div>
    </>
  );
}

/**
 * The task “Uhren” in the body of the task panel: a sentence that says what it is about (not once every clock is
 * synced, when the head says so), what went wrong in the last search for suggestions, if anything, and the table of
 * clocks.
 */
function DeviceClockTask(
  props: DeviceClockTableProps & {
    analysis: ReturnType<typeof useAnalysis>;
    /** Whether every clock is synced; the table then stands without the sentence above it, as in the design. */
    isDone: boolean;
  },
) {
  const { sessionView, analysis, justSyncedDeviceIds, onProposalsAccepted, initialFocusDeviceId } = props;
  return (
    <>
      {!props.isDone && (
        <p className={styles.lead}>
          <Trans comment="Above the table of clocks: what the task “Uhren” is about. The first sentence is set bold.">
            <b>Zuerst die Uhren.</b> Jedes Gerät braucht einen Anker oder „Uhr stimmt“. Wo es Ton gibt, schlägt Feldspur
            den Anker vor.
          </Trans>
        </p>
      )}
      {analysis.error != null && (
        <div className={styles.searchError}>
          <ErrorNote error={analysis.error} />
          <LinkButton onClick={analysis.dismissError}>
            <Trans comment="Link in a note: takes the note away, nothing else changes">Ausblenden</Trans>
          </LinkButton>
        </div>
      )}
      <DeviceClockTable
        sessionView={sessionView}
        justSyncedDeviceIds={justSyncedDeviceIds}
        onProposalsAccepted={onProposalsAccepted}
        initialFocusDeviceId={initialFocusDeviceId}
      />
    </>
  );
}

/**
 * What stands in the head of the task panel between the tabs and the help: the tools (`TaskPanelTools`), or, once every
 * clock is synced, “Die Zeitachse steht.” (`TimelineDoneSummary`). The summary takes the focus of the search it
 * replaces, but not when the head showed it from the start (the room opened so, or a flow closed into it).
 */
function TaskPanelHeaderTools(props: {
  sessionView: SessionView;
  analysis: ReturnType<typeof useAnalysis>;
  /** Whether every clock is synced and no search runs. */
  isDone: boolean;
  /** Notes which devices' suggestions “Alle eindeutigen übernehmen” just accepted. */
  onProposalsAccepted: (deviceIds: readonly string[]) => void;
}) {
  const { sessionView, isDone } = props;
  const [wasDoneOnMount] = useState(isDone);
  return isDone ? (
    <TimelineDoneSummary syncedClockCount={countSyncedDeviceClocks(sessionView)} takesLostFocus={!wasDoneOnMount} />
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
    <span ref={toolsRef} className={styles.tools}>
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
