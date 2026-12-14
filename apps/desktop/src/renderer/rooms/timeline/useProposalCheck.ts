import { useEffect, useState } from "react";
import type { SessionView } from "../../../shared/api.ts";
import { getStereoPair } from "./stereoPair.ts";
import { timeline } from "./store.ts";

/**
 * The suggestion that is listened to in the task panel (“Zur Kontrolle anhören”), as the room's store names it, with
 * its two recordings. A suggestion that is gone (accepted, discarded, undone elsewhere) or whose files left the
 * session is not listened to: the store forgets it, so it does not come back by itself (with “Wiederholen”, say), and
 * the task panel shows its task. Leaving the room forgets it as well (`TaskPanel`): coming back shows the table,
 * nothing sounds.
 *
 * @param onAccepted Called with the device whose suggestion was accepted from the pane.
 * @returns `listenedProposal`: the suggestion and its pair, or `null`; `close`: leaves the pane, saying whether the
 *   suggestion was accepted; `lastListenedDeviceId`: the device whose suggestion was listened to last, whose row
 *   takes the focus as the table of clocks comes back, if the focus went with the pane.
 */
export function useProposalCheck(view: SessionView, onAccepted: (deviceId: string) => void) {
  const flow = timeline.useValue((state) => state.taskPanelFlow);
  const listenedProposalId = flow?.kind === "proposalCheck" ? flow.anchorId : null;
  const proposal = view.proposals.find((candidate) => candidate.anchorId === listenedProposalId) ?? null;
  // The reference is the suggestion's first file: it sounds in the left ear.
  const pair = proposal && getStereoPair({ left: proposal.a, right: proposal.b }, view);
  const listenedProposal = proposal && pair ? { proposal, pair } : null;
  // Kept apart from the store: the device is still known after the suggestion is gone from the view.
  const [lastListenedDeviceId, setLastListenedDeviceId] = useState<string | null>(null);
  if (proposal && proposal.deviceId !== lastListenedDeviceId) setLastListenedDeviceId(proposal.deviceId);

  const isGone = listenedProposalId !== null && listenedProposal === null;
  useEffect(() => {
    if (isGone) timeline.send({ type: "endFlow" });
  }, [isGone]);

  return {
    listenedProposal,
    lastListenedDeviceId,
    close: (isAccepted: boolean) => {
      if (isAccepted && proposal?.deviceId) onAccepted(proposal.deviceId);
      timeline.send({ type: "endFlow" });
    },
  };
}
