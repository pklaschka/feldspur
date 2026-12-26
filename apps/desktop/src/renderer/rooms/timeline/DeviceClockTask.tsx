/**
 * The task “Uhren” in the task panel (`/session/<session>/timeline/clocks`): the table of clocks with its head, and the
 * flows that take its place for a while (`TaskPanelFlow`: listening, setting an anchor, fine alignment).
 */
import { Trans } from "@lingui/react/macro";
import { useId, useState } from "react";
import type { SessionView } from "../../../shared/api.ts";
import { useAfterLeaving } from "../../session/index.ts";
import { AnalysisErrorNote } from "./AnalysisErrorNote.tsx";
import { AnchorCheckFlow } from "./AnchorCheckFlow.tsx";
import { AnchorFlow } from "./AnchorFlow.tsx";
import { AnchorRefinementFlow } from "./AnchorRefinementFlow.tsx";
import { DeviceClockHelp } from "./DeviceClockHelp.tsx";
import { DeviceClockTable, NoDeviceClockNote, type DeviceClockTableProps } from "./DeviceClockTable.tsx";
import { DeviceClockTaskTools } from "./DeviceClockTaskTools.tsx";
import { ProposalCheckFlow } from "./ProposalCheckFlow.tsx";
import { TaskLead } from "./TaskLead.tsx";
import { isTimelineWorkDone } from "./timelineProgress.ts";
import { TaskPanelHeader } from "./TaskPanelHeader.tsx";
import { timeline } from "./store.ts";
import { useAnalysis } from "./useAnalysis.ts";
import { useAnchorCheck } from "./useAnchorCheck.ts";
import { useAnchorFlowDevice } from "./useAnchorFlowDevice.ts";
import { useAnchorRefinement } from "./useAnchorRefinement.ts";
import { useProposalCheck } from "./useProposalCheck.ts";
import { useTaskSessionView } from "./useTaskSessionView.ts";

/**
 * The task “Uhren”, the content of the task panel at `/session/<session>/timeline/clocks` (a child route of the room):
 * the head with the tabs, “Vorschläge aus den Tonspuren suchen” (`AnalysisSearch`), “Wie funktioniert das?” and the
 * button that folds the panel; below it a sentence on what the task is about, what went wrong in the last search, if
 * anything, and the table of clocks. Once all three tasks are done, the head says “Die Zeitachse steht.” in the place
 * of the search, and the sentence goes. While a suggestion is listened to (“Anhören” in its row), the pane
 * `ProposalCheckFlow` takes the place of the table and the head says “Zur Kontrolle anhören”; “Uhren” leads back. A set
 * anchor is listened to in the same place (`AnchorCheckFlow`). While an anchor is set (“Anker setzen” in a row),
 * `AnchorFlow` takes the place of head and table, and so does `AnchorRefinementFlow` while an anchor is finely aligned
 * (“Fein abgleichen”). Leaving the task (another task, another room) ends any of these flows. Reads the session's view
 * itself; the room's route has loaded it.
 */
export function DeviceClockTask() {
  const sessionView = useTaskSessionView();
  const justSyncedDeviceIds = timeline.useValue((state) => state.justSyncedDeviceIds);
  const anchorFlowDevice = useAnchorFlowDevice(sessionView);
  const anchorRefinement = useAnchorRefinement(sessionView);
  // Leaving the task ends a flow, so coming back shows the table and nothing sounds. Only once it is really left: the
  // card of an anchor starts a flow from another task, just before this one appears.
  useAfterLeaving(() => timeline.send({ type: "endFlow" }));
  // Still known after the flow closed: the device's row takes the focus as the table comes back.
  const [lastAnchorFlowDeviceId, setLastAnchorFlowDeviceId] = useState<string | null>(null);
  if (anchorFlowDevice && anchorFlowDevice.id !== lastAnchorFlowDeviceId)
    setLastAnchorFlowDeviceId(anchorFlowDevice.id);
  if (anchorRefinement)
    return (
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
    );
  if (anchorFlowDevice)
    return (
      <AnchorFlow
        key={anchorFlowDevice.id}
        sessionView={sessionView}
        device={anchorFlowDevice}
        onClose={(isAnchorSet) => {
          if (isAnchorSet) setJustSyncedDevices([anchorFlowDevice.id]);
          timeline.send({ type: "endFlow" });
        }}
      />
    );
  return (
    <TableWithHeader
      sessionView={sessionView}
      justSyncedDeviceIds={justSyncedDeviceIds}
      onDevicesSynced={setJustSyncedDevices}
      lastAnchorFlowDeviceId={lastAnchorFlowDeviceId}
    />
  );
}

/**
 * The head of the task panel with the table of clocks below it, or, while a suggestion or a set anchor is listened to,
 * with the pane `ProposalCheckFlow` or `AnchorCheckFlow` in the table's place.
 */
function TableWithHeader(props: {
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
  // Once all three tasks are done, the head says so in the place of the search, unless a search still runs.
  const isDone = isTimelineWorkDone(sessionView) && analysis.currentRun === null;
  // The suggestion or the set anchor that is listened to takes the place of the table.
  const proposalCheck = useProposalCheck(sessionView, (deviceId) => onDevicesSynced([deviceId]));
  const anchorCheck = useAnchorCheck(sessionView);
  const [{ listenedProposal }, { listenedAnchor }] = [proposalCheck, anchorCheck];
  const listenedDeviceId = listenedProposal?.proposal.deviceId ?? listenedAnchor?.device.id ?? null;
  const lastListenedDeviceId = useLastListenedDeviceId(listenedDeviceId);
  const closeAnchorCheck = listenedAnchor ? anchorCheck.close : undefined;
  const showClocks = listenedProposal ? () => proposalCheck.close(false) : closeAnchorCheck;
  return (
    <>
      <TaskPanelHeader
        sessionView={sessionView}
        bodyId={bodyId}
        help={DeviceClockHelp}
        onShowClocks={showClocks}
        tools={
          <DeviceClockTaskTools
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
          <DeviceClockTaskBody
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
 * The body of the task “Uhren”: a sentence that says what it is about (not once all three tasks are done, when the head
 * says so), what went wrong in the last search for suggestions, if anything, and the table of clocks, or, in a session
 * without a device with a clock, a sentence in its place.
 */
function DeviceClockTaskBody(
  props: DeviceClockTableProps & {
    analysis: ReturnType<typeof useAnalysis>;
    /**
     * Whether all three tasks of the room are done; the table then stands without the sentence above it, as in the
     * design.
     */
    isDone: boolean;
  },
) {
  const { sessionView, analysis, justSyncedDeviceIds, onProposalsAccepted, initialFocusDeviceId } = props;
  return (
    <>
      {!props.isDone && (
        <TaskLead>
          <Trans comment="Above the table of clocks: what the task “Uhren” is about. The first sentence is set bold.">
            <b>Zuerst die Uhren.</b> Jedes Gerät braucht einen Anker oder „Uhr stimmt“. Wo es Ton gibt, schlägt Feldspur
            den Anker vor.
          </Trans>
        </TaskLead>
      )}
      {analysis.error != null && <AnalysisErrorNote error={analysis.error} onDismiss={analysis.dismissError} />}
      {sessionView.devices.length === 0 ? (
        <NoDeviceClockNote />
      ) : (
        <DeviceClockTable
          sessionView={sessionView}
          justSyncedDeviceIds={justSyncedDeviceIds}
          onProposalsAccepted={onProposalsAccepted}
          initialFocusDeviceId={initialFocusDeviceId}
        />
      )}
    </>
  );
}

/**
 * The device of the pane that was open last, whichever of the two it was (suggestion or set anchor): its row takes the
 * focus as the table comes back, if the focus went with the pane. Kept apart from the store: still known once what the
 * pane was about is gone.
 *
 * @param listenedDeviceId The device of the pane open now; `null` while none is.
 */
function useLastListenedDeviceId(listenedDeviceId: string | null): string | null {
  const [lastListenedDeviceId, setLastListenedDeviceId] = useState<string | null>(null);
  if (listenedDeviceId !== null && listenedDeviceId !== lastListenedDeviceId) setLastListenedDeviceId(listenedDeviceId);
  return lastListenedDeviceId;
}

function setJustSyncedDevices(deviceIds: readonly string[]) {
  return timeline.send({ type: "setJustSyncedDevices", deviceIds });
}
