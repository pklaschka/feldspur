import { useEffect } from "react";
import type { SessionView } from "../../../shared/api.ts";
import { findAnchorRefinement, type AnchorRefinement } from "./anchorRefinement.ts";
import { timeline } from "./store.ts";

/**
 * The anchor that is finely aligned in the task panel (“Feinabgleich”), as the room's store names it: a set anchor,
 * or a suggestion that has not been accepted yet. An anchor that is gone (deleted, undone elsewhere), whose files
 * left the session or are no recordings is not aligned: the store forgets it and the task panel shows its task.
 * Leaving the room forgets it as well (`TaskPanel`).
 *
 * @returns What fine alignment needs to know of the anchor, or `null` while none is aligned.
 */
export function useAnchorRefinement(sessionView: SessionView): AnchorRefinement | null {
  const flow = timeline.useValue((state) => state.taskPanelFlow);
  const refinedAnchorId = flow?.kind === "anchorRefinement" ? flow.anchorId : null;
  const anchorRefinement = refinedAnchorId === null ? null : findRefinementById(sessionView, refinedAnchorId);
  const isGone = refinedAnchorId !== null && anchorRefinement === null;
  useEffect(() => {
    if (isGone) timeline.send({ type: "endFlow" });
  }, [isGone]);
  return anchorRefinement;
}

/** A set anchor by its id, or the suggestion of that id, as fine alignment sees it. */
function findRefinementById(sessionView: SessionView, anchorId: string): AnchorRefinement | null {
  const anchor = sessionView.anchors.find((candidate) => candidate.id === anchorId);
  if (anchor) {
    const refinement = findAnchorRefinement(anchor, sessionView, null);
    // A set anchor has already moved the clock: the device says how far it is off.
    return refinement && { ...refinement, previousAnchorOffsetMs: refinement.device.offsetMs };
  }
  const proposal = sessionView.proposals.find((candidate) => candidate.anchorId === anchorId);
  return proposal
    ? findAnchorRefinement({ ...proposal, id: proposal.anchorId }, sessionView, proposal.impliedOffsetMs)
    : null;
}
