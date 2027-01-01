/** What a check by ear is about: a suggestion or a set anchor, with the pair of recordings that belongs to it. */
import type { DeviceView, ProposalView, SessionView } from "../../../../../shared/api/index.ts";
import { getStereoPair, type StereoPair } from "../stereoPair.ts";
import { findAnchorRefinement } from "../anchorRefinement/index.ts";

/** The check of a set anchor by ear: which one, whose clock it sets, and its two recordings as they sound. */
export interface AnchorCheck {
  anchorId: string;
  /** The device whose clock the anchor sets. */
  device: DeviceView;
  /** The recording the clock is measured against in the left ear, the recording of the device in the right. */
  pair: StereoPair;
}

/** The check of a suggestion by ear: the suggestion and its two recordings as they sound. */
export interface ProposalCheck {
  proposal: ProposalView;
  pair: StereoPair;
}

/** A set anchor by its id with its pair; `null` unless it ties two recordings that are both in the session. */
export function findAnchorCheck(sessionView: SessionView, anchorId: string): AnchorCheck | null {
  const anchor = sessionView.anchors.find((candidate) => candidate.id === anchorId);
  const anchorRefinement = anchor ? findAnchorRefinement(anchor, sessionView, null) : null;
  if (!anchorRefinement) return null;
  const { referencePoint, deviceClockPoint } = anchorRefinement;
  const pair = getStereoPair(
    {
      left: { sourceId: referencePoint.source.id, atMediaMs: referencePoint.atMediaMs },
      right: { sourceId: deviceClockPoint.source.id, atMediaMs: deviceClockPoint.atMediaMs },
    },
    sessionView,
  );
  return pair && { anchorId: anchorRefinement.anchorId, device: anchorRefinement.device, pair };
}

/** A suggestion by the id of its anchor with its pair; `null` when it is gone or its files left the session. */
export function findProposalCheck(sessionView: SessionView, anchorId: string): ProposalCheck | null {
  const proposal = sessionView.proposals.find((candidate) => candidate.anchorId === anchorId);
  // The reference is the suggestion's first file: it sounds in the left ear.
  const pair = proposal && getStereoPair({ left: proposal.a, right: proposal.b }, sessionView);
  return proposal && pair ? { proposal, pair } : null;
}
