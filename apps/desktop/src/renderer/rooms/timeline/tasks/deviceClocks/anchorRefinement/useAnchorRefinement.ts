import { useEffect } from "react";
import type { SessionView } from "../../../../../../shared/api/index.ts";
import { timeline } from "../../../store.ts";
import { type AnchorRefinement, findAnchorRefinement } from "../../../model/index.ts";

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
  // Syncs the open flow (the room's store) with the session: the flow ends when its anchor is gone.
  useEffect(() => {
    if (isGone) timeline.send({ type: "endFlow" });
  }, [isGone]);
  return anchorRefinement;
}

/** A set anchor by its id, or the suggestion of that id, as fine alignment sees it; `null` when it cannot be aligned. */
export function findRefinementById(sessionView: SessionView, anchorId: string): AnchorRefinement | null {
  const anchor = sessionView.anchors.find((candidate) => candidate.id === anchorId);
  // How far the clock is off by this anchor alone, as the main process says; with several anchors for one device
  // the device's offset follows only one of them.
  if (anchor) return findAnchorRefinement(anchor, sessionView, anchor.anchorOffsetMs);
  const proposal = sessionView.proposals.find((candidate) => candidate.anchorId === anchorId);
  return proposal
    ? findAnchorRefinement({ ...proposal, id: proposal.anchorId }, sessionView, proposal.anchorOffsetMs)
    : null;
}
