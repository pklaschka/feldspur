import { useEffect } from "react";
import type { SessionView } from "../../../../../../shared/api/index.ts";
import { timeline } from "../../../store.ts";
import { findAnchorCheck } from "../../../model/index.ts";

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
