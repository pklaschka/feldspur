/**
 * Which flow of “Uhren” the task panel shows in the place of the table of clocks (`TaskPanelFlow` in the room's store),
 * for the head of the panel; the task itself draws the flow (`DeviceClockTask`).
 */
import type { SessionView } from "../../../shared/api.ts";
import type { TaskPanelFlow } from "./store.ts";
import { findListenedAnchor } from "./useAnchorCheck.ts";
import { findAnchorFlowDevice } from "./useAnchorFlowDevice.ts";
import { findRefinementById } from "./useAnchorRefinement.ts";
import { findListenedProposal } from "./useProposalCheck.ts";

/** What the task panel needs to know of a flow that stands in the place of its task. */
export interface ShownFlow {
  /**
   * The flow brings a header of its own (`TaskPanelFlowHeader` with its way back), and the panel leaves out its head.
   * Otherwise the head stays and carries the flow's title in place of the tools (`DeviceClockTaskTools`).
   */
  hasOwnHeader: boolean;
}

/**
 * The flow shown in the place of the table of clocks.
 *
 * @param taskPanelFlow The flow the room's store names.
 * @returns `null` while there is none, and when what it is about is gone from the session: the table is shown then,
 *   and the store forgets the flow right after (`useProposalCheck` and its like).
 */
export function findShownFlow(taskPanelFlow: TaskPanelFlow | null, sessionView: SessionView): ShownFlow | null {
  switch (taskPanelFlow?.kind) {
    case "anchor":
      return findAnchorFlowDevice(sessionView, taskPanelFlow.deviceId) && { hasOwnHeader: true };
    case "anchorRefinement":
      return findRefinementById(sessionView, taskPanelFlow.anchorId) && { hasOwnHeader: true };
    case "proposalCheck":
      return findListenedProposal(sessionView, taskPanelFlow.anchorId) && { hasOwnHeader: false };
    case "anchorCheck":
      return findListenedAnchor(sessionView, taskPanelFlow.anchorId) && { hasOwnHeader: false };
    case undefined:
      return null;
  }
}
