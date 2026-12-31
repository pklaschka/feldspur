/**
 * The task “Uhren” in the task panel (`/session/<session>/timeline/clocks`): the table of clocks, and the flows that
 * take its place for a while (`TaskPanelFlow`: listening, setting an anchor, fine alignment).
 */
import { useState } from "react";
import type { SessionView } from "../../../shared/api.ts";
import { useAfterLeaving } from "../../session/index.ts";
import { AnalysisErrorNote } from "./AnalysisErrorNote.tsx";
import { AnchorCheckFlow } from "./AnchorCheckFlow.tsx";
import { AnchorFlow } from "./AnchorFlow.tsx";
import { AnchorRefinementFlow } from "./AnchorRefinementFlow.tsx";
import { DeviceClockTable, type DeviceClockTableProps } from "./DeviceClockTable.tsx";
import { ProposalCheckFlow } from "./ProposalCheckFlow.tsx";
import { timeline } from "./store.ts";
import { useAnalysisError } from "./useAnalysis.ts";
import { useAnchorCheck } from "./useAnchorCheck.ts";
import { useAnchorFlowDevice } from "./useAnchorFlowDevice.ts";
import { useAnchorRefinement } from "./useAnchorRefinement.ts";
import { useProposalCheck } from "./useProposalCheck.ts";
import { useTaskSessionView } from "./useTaskSessionView.ts";

/**
 * The task “Uhren”, the content of the task panel at `/session/<session>/timeline/clocks` (a child route of the room):
 * what went wrong in the last search for suggestions, if anything, and the table of clocks; head and sentence are the
 * panel's (`TaskPanel`). While a suggestion is listened to (“Anhören” in its row), the pane `ProposalCheckFlow` takes the
 * place of the table and the head says “Zur Kontrolle anhören”; “Uhren” leads back. A set anchor is listened to in the
 * same place (`AnchorCheckFlow`). While an anchor is set (“Anker setzen” in a row), `AnchorFlow` takes the place of head
 * and table, and so does `AnchorRefinementFlow` while an anchor is finely aligned (“Fein abgleichen”); the panel learns
 * of all of them from `findShownFlow`. Leaving the task (another task, another room) ends any of these flows. Reads the
 * session's view itself; the room's route has loaded it.
 */
export function DeviceClockTask() {
  const sessionView = useTaskSessionView();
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
  return <TableOrListenedPair sessionView={sessionView} lastAnchorFlowDeviceId={lastAnchorFlowDeviceId} />;
}

/**
 * The table of clocks or, while a suggestion or a set anchor is listened to, the pane `ProposalCheckFlow` or
 * `AnchorCheckFlow` in its place.
 */
function TableOrListenedPair(props: {
  sessionView: SessionView;
  /**
   * The device “Anker setzen” or “Feinabgleich” was last open for here, whether the anchor was set or not; its row
   * takes the focus if the focus went with that flow. Those flows take the place of this component, so a pane listened
   * to since it came back is newer and goes first.
   */
  lastAnchorFlowDeviceId: string | null;
}) {
  const { sessionView, lastAnchorFlowDeviceId } = props;
  const { listenedProposal, close: closeProposalCheck } = useProposalCheck(sessionView, (deviceId) =>
    setJustSyncedDevices([deviceId]),
  );
  const { listenedAnchor, close: closeAnchorCheck } = useAnchorCheck(sessionView);
  const listenedDeviceId = listenedProposal?.proposal.deviceId ?? listenedAnchor?.device.id ?? null;
  const lastListenedDeviceId = useLastListenedDeviceId(listenedDeviceId);
  if (listenedProposal)
    return (
      <ProposalCheckFlow
        key={listenedProposal.proposal.anchorId}
        sessionView={sessionView}
        {...listenedProposal}
        onClose={closeProposalCheck}
      />
    );
  if (listenedAnchor)
    return <AnchorCheckFlow key={listenedAnchor.anchorId} listenedAnchor={listenedAnchor} onClose={closeAnchorCheck} />;
  return (
    <DeviceClockTaskBody
      sessionView={sessionView}
      initialFocusDeviceId={lastListenedDeviceId ?? lastAnchorFlowDeviceId}
    />
  );
}

/**
 * What went wrong in the last search for suggestions, if anything, and the table of clocks. A session without a device
 * with a clock has no table; the sentence above says so (`DeviceClockTaskLead`).
 */
function DeviceClockTaskBody(props: Pick<DeviceClockTableProps, "sessionView" | "initialFocusDeviceId">) {
  const { sessionView, initialFocusDeviceId } = props;
  const justSyncedDeviceIds = timeline.useValue((state) => state.justSyncedDeviceIds);
  const { error, dismissError } = useAnalysisError(sessionView.session.id);
  return (
    <>
      {error != null && <AnalysisErrorNote error={error} onDismiss={dismissError} />}
      {sessionView.devices.length > 0 && (
        <DeviceClockTable
          sessionView={sessionView}
          justSyncedDeviceIds={justSyncedDeviceIds}
          onProposalsAccepted={setJustSyncedDevices}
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
