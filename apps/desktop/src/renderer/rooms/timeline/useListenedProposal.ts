import { useState } from "react";
import type { SessionView } from "../../../shared/api.ts";
import { getListenedPair } from "./listening.ts";
import { timeline } from "./store.ts";

/**
 * The suggestion that is listened to in the work area (“Zur Kontrolle anhören”), as the room's store names it, with
 * its two recordings. A suggestion that is gone (accepted, discarded, undone elsewhere) or whose files left the
 * session is not listened to: the work area shows its task then.
 *
 * @param onAccepted Called with the device whose suggestion was accepted from the pane.
 * @returns `listened`: the suggestion and its pair, or `null`; `close`: leaves the pane, saying whether the
 *   suggestion was accepted; `lastDeviceId`: the device whose suggestion was listened to last, whose row takes the
 *   focus as the table of clocks comes back.
 */
export function useListenedProposal(view: SessionView, onAccepted: (deviceId: string) => void) {
  const listenedProposalId = timeline.useValue((state) => state.listenedProposalId);
  const [lastDeviceId, setLastDeviceId] = useState<string | null>(null);
  const proposal = view.proposals.find((candidate) => candidate.anchorId === listenedProposalId) ?? null;
  const pair = proposal && getListenedPair(proposal, view);
  return {
    listened: proposal && pair ? { proposal, pair } : null,
    lastDeviceId,
    close: (isAccepted: boolean) => {
      const deviceId = proposal?.deviceId ?? null;
      if (isAccepted && deviceId) onAccepted(deviceId);
      setLastDeviceId(deviceId);
      timeline.send({ type: "stopListening" });
    },
  };
}
