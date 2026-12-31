import { useEffect } from "react";
import type { ProposalView, SessionView } from "../../../../../../shared/api/index.ts";
import { getStereoPair, type StereoPair } from "./stereoPair.ts";
import { timeline } from "../../../store.ts";

/** A suggestion that is listened to, with its two recordings as they sound. */
export interface ListenedProposal {
  proposal: ProposalView;
  pair: StereoPair;
}

/**
 * The suggestion that is listened to in the task panel (“Zur Kontrolle anhören”), as the room's store names it, with
 * its two recordings. A suggestion that is gone (accepted, discarded, undone elsewhere) or whose files left the
 * session is not listened to: the store forgets it, so it does not come back by itself (with “Wiederholen”, say), and
 * the task panel shows its task. Leaving the room forgets it as well (`TaskPanel`): coming back shows the table,
 * nothing sounds.
 *
 * @param onAccepted Called with the device whose suggestion was accepted from the pane.
 * @returns `listenedProposal`: the suggestion and its pair, or `null`; `close`: leaves the pane, saying whether the
 *   suggestion was accepted.
 */
export function useProposalCheck(sessionView: SessionView, onAccepted: (deviceId: string) => void) {
  const flow = timeline.useValue((state) => state.taskPanelFlow);
  const listenedProposalId = flow?.kind === "proposalCheck" ? flow.anchorId : null;
  const listenedProposal = listenedProposalId === null ? null : findListenedProposal(sessionView, listenedProposalId);
  const isGone = listenedProposalId !== null && listenedProposal === null;
  // Syncs the open flow (the room's store) with the session: the flow ends when its suggestion is gone.
  useEffect(() => {
    if (isGone) timeline.send({ type: "endFlow" });
  }, [isGone]);

  return {
    listenedProposal,
    close: (isAccepted: boolean) => {
      const deviceId = listenedProposal?.proposal.deviceId;
      if (isAccepted && deviceId) onAccepted(deviceId);
      timeline.send({ type: "endFlow" });
    },
  };
}

/** A suggestion by the id of its anchor with its pair; `null` when it is gone or its files left the session. */
export function findListenedProposal(sessionView: SessionView, anchorId: string): ListenedProposal | null {
  const proposal = sessionView.proposals.find((candidate) => candidate.anchorId === anchorId);
  // The reference is the suggestion's first file: it sounds in the left ear.
  const pair = proposal && getStereoPair({ left: proposal.a, right: proposal.b }, sessionView);
  return proposal && pair ? { proposal, pair } : null;
}
