import { useEffect } from "react";
import type { DeviceView, SessionView } from "../../../../../../shared/api/index.ts";
import { findAnchorRefinement } from "../anchorRefinement/index.ts";
import { getStereoPair, type StereoPair } from "./stereoPair.ts";
import { timeline } from "../../../store.ts";

/** The check of a set anchor by ear: which one, whose clock it sets, and its two recordings as they sound. */
export interface AnchorCheck {
  anchorId: string;
  /** The device whose clock the anchor sets. */
  device: DeviceView;
  /** The recording the clock is measured against in the left ear, the recording of the device in the right. */
  pair: StereoPair;
}

/**
 * The set anchor that is listened to in the task panel (“Anhören” on the anchor's card and in its device's menu), as
 * the room's store names it. An anchor that is gone (deleted, undone elsewhere), whose files left the session or
 * are no recordings is not listened to: the store forgets it and the task panel shows its task. Leaving the room
 * forgets it as well (`TaskPanel`).
 *
 * @returns `anchorCheck`: the anchor and its pair, or `null`; `close`: leaves the pane.
 */
export function useAnchorCheck(sessionView: SessionView) {
  const flow = timeline.useValue((state) => state.taskPanelFlow);
  const checkedAnchorId = flow?.kind === "anchorCheck" ? flow.anchorId : null;
  const anchorCheck = checkedAnchorId === null ? null : findAnchorCheck(sessionView, checkedAnchorId);
  const isGone = checkedAnchorId !== null && anchorCheck === null;
  // Syncs the open flow (the room's store) with the session: the flow ends when its anchor is gone.
  useEffect(() => {
    if (isGone) timeline.send({ type: "endFlow" });
  }, [isGone]);

  return { anchorCheck, close: () => timeline.send({ type: "endFlow" }) };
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
