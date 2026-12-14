import { useEffect, useState } from "react";
import type { SessionView } from "../../../shared/api.ts";
import { findAnchorRefinement, type AnchorRefinement } from "./anchorRefinement.ts";
import { getStereoPair, type StereoPair } from "./stereoPair.ts";
import { timeline } from "./store.ts";

/** A set anchor that is listened to: what is known of it, and its two recordings as they sound. */
export interface CheckedAnchor {
  /** The anchor's two points and the device whose clock it sets, as fine alignment knows them too. */
  anchorRefinement: AnchorRefinement;
  /** The recording the clock is measured against in the left ear, the recording of the device in the right. */
  pair: StereoPair;
}

/**
 * The set anchor that is listened to in the task panel (“Anhören” on the anchor's card and in its device's menu), as
 * the room's store names it. An anchor that is gone (deleted, undone elsewhere), whose files left the session or
 * are no recordings is not listened to: the store forgets it and the task panel shows its task. Leaving the room
 * forgets it as well (`TaskPanel`).
 *
 * @returns `checkedAnchor`: the anchor and its pair, or `null`; `close`: leaves the pane; `lastCheckedDeviceId`: the
 *   device whose anchor was listened to last, whose row takes the focus as the table of clocks comes back, if the
 *   focus went with the pane.
 */
export function useAnchorCheck(view: SessionView) {
  const flow = timeline.useValue((state) => state.taskPanelFlow);
  const checkedAnchorId = flow?.kind === "anchorCheck" ? flow.anchorId : null;
  const checkedAnchor = checkedAnchorId === null ? null : findCheckedAnchor(view, checkedAnchorId);
  const checkedDeviceId = checkedAnchor?.anchorRefinement.device.id ?? null;
  // Kept apart from the store: the device is still known after the pane closed.
  const [lastCheckedDeviceId, setLastCheckedDeviceId] = useState<string | null>(null);
  if (checkedDeviceId !== null && checkedDeviceId !== lastCheckedDeviceId) setLastCheckedDeviceId(checkedDeviceId);

  const isGone = checkedAnchorId !== null && checkedAnchor === null;
  useEffect(() => {
    if (isGone) timeline.send({ type: "endFlow" });
  }, [isGone]);

  return { checkedAnchor, lastCheckedDeviceId, close: () => timeline.send({ type: "endFlow" }) };
}

/** A set anchor by its id with its pair; `null` unless it ties two recordings that are both in the session. */
function findCheckedAnchor(view: SessionView, anchorId: string): CheckedAnchor | null {
  const anchor = view.anchors.find((candidate) => candidate.id === anchorId);
  const anchorRefinement = anchor ? findAnchorRefinement(anchor, view, null) : null;
  if (!anchorRefinement) return null;
  const { trueTimePoint, deviceClockPoint } = anchorRefinement;
  const pair = getStereoPair(
    {
      left: { sourceId: trueTimePoint.row.id, atMediaMs: trueTimePoint.atMediaMs },
      right: { sourceId: deviceClockPoint.row.id, atMediaMs: deviceClockPoint.atMediaMs },
    },
    view,
  );
  return pair && { anchorRefinement, pair };
}
