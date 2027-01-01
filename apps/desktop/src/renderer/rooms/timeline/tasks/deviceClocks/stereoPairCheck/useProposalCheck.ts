import { useEffect } from "react";
import type { SessionView } from "../../../../../../shared/api/index.ts";
import { timeline } from "../../../store.ts";
import { findProposalCheck } from "../../../model/index.ts";

/**
 * The suggestion that is listened to in the task panel (“Zur Kontrolle anhören”), as the room's store names it, with
 * its two recordings. A suggestion that is gone (accepted, discarded, undone elsewhere) or whose files left the
 * session is not listened to: the store forgets it, so it does not come back by itself (with “Wiederholen”, say), and
 * the task panel shows its task. Leaving the room forgets it as well (`TaskPanel`): coming back shows the table,
 * nothing sounds.
 *
 * @param onAccepted Called with the device whose suggestion was accepted from the pane.
 * @returns `proposalCheck`: the suggestion and its pair, or `null`; `close`: leaves the pane, saying whether the
 *   suggestion was accepted.
 */
export function useProposalCheck(sessionView: SessionView, onAccepted: (deviceId: string) => void) {
  const flow = timeline.useValue((state) => state.taskPanelFlow);
  const checkedAnchorId = flow?.kind === "proposalCheck" ? flow.anchorId : null;
  const proposalCheck = checkedAnchorId === null ? null : findProposalCheck(sessionView, checkedAnchorId);
  const isGone = checkedAnchorId !== null && proposalCheck === null;
  // Syncs the open flow (the room's store) with the session: the flow ends when its suggestion is gone.
  useEffect(() => {
    if (isGone) timeline.send({ type: "endFlow" });
  }, [isGone]);

  return {
    proposalCheck,
    close: (isAccepted: boolean) => {
      const deviceId = proposalCheck?.proposal.deviceId;
      if (isAccepted && deviceId) onAccepted(deviceId);
      timeline.send({ type: "endFlow" });
    },
  };
}
