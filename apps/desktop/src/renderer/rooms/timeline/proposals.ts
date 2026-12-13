/**
 * Suggestions from the audio analysis as the table of clocks reads them: which one counts for a device, and whether
 * the audio tracks matched clearly enough to accept it without listening first.
 */
import type { ProposalRow, SessionView } from "../../../shared/api.ts";
import { findDeviceProposal } from "../../platform/index.ts";

/**
 * From this confidence on the audio tracks matched clearly: the analysis puts a match it calls certain into the
 * upper half of the scale and a weak one into the lower (`packages/media/src/analyze.ts`).
 */
const CLEAR_CONFIDENCE = 0.5;

/** Did the audio tracks match clearly? A weak match is to be listened to before it is accepted. */
export function isClearProposal(proposal: Pick<ProposalRow, "confidence">): boolean {
  return (proposal.confidence ?? 0) >= CLEAR_CONFIDENCE;
}

/**
 * The suggestions that “Alle eindeutigen Vorschläge übernehmen” accepts: for every device whose clock still waits
 * for a sync the one that counts, where the audio tracks matched clearly.
 */
export function findClearProposals(view: Pick<SessionView, "devices" | "proposals">): ProposalRow[] {
  return view.devices.flatMap((device) => {
    if (device.isReference || device.offsetMs !== null) return [];
    const proposal = findDeviceProposal(device, view);
    return proposal && isClearProposal(proposal) ? [proposal] : [];
  });
}
