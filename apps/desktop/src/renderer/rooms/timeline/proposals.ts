/**
 * Suggestions from the audio analysis as the table of clocks reads them: which one counts for a device, and whether
 * the audio tracks matched clearly enough to accept it without listening first.
 */
import type { ProposalRow, SessionView } from "../../../shared/api.ts";
import { findDeviceProposal } from "../../platform/index.ts";

/**
 * The highest confidence a weak match can get: the analysis puts a match it calls certain into 0.5 … 1 and every
 * other into 0 … 0.5 (`packages/media/src/analyze.ts`). Both ends meet at 0.5, and a weak clap with the loudest claps
 * lands there, while a certain match ends up above it (comparing audio tracks counts as certain only from a score of
 * 0.25 on, which gives at least 0.63). So 0.5 itself still counts as weak.
 */
const HIGHEST_WEAK_CONFIDENCE = 0.5;

/** Did the audio tracks match clearly? A weak match is to be listened to before it is accepted. */
export function isClearProposal(proposal: Pick<ProposalRow, "confidence">): boolean {
  return (proposal.confidence ?? 0) > HIGHEST_WEAK_CONFIDENCE;
}

/**
 * The suggestions that “Alle eindeutigen übernehmen” accepts: for every device whose clock still waits
 * for a sync the one that counts, where the audio tracks matched clearly.
 */
export function findClearProposals(view: Pick<SessionView, "devices" | "proposals">): ProposalRow[] {
  return view.devices.flatMap((device) => {
    if (device.isReference || device.offsetMs !== null) return [];
    const proposal = findDeviceProposal(device, view);
    return proposal && isClearProposal(proposal) ? [proposal] : [];
  });
}
