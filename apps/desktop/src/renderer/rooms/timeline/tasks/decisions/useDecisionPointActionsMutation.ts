import { contextKey } from "@feldspur/core/resolve";
import { useLingui } from "@lingui/react/macro";
import { useNavigate } from "@tanstack/react-router";
import type { RefObject } from "react";
import type { SourceView } from "../../../../../shared/api/index.ts";
import { announce } from "../../../../ui/index.ts";
import { type FileDecisionPoint, TIMELINE_TASK_PATHS } from "../../model/index.ts";
import { useSessionChangeMutation } from "../../../../files/index.ts";
import type { SessionChange } from "../../useSessionChangeMutation.ts";
import type { useDecisionKeyHint } from "./DecisionKeyHint.tsx";
import type { DecisionPointActions } from "./rows/index.ts";
import type { useDecisionPoints } from "./useDecisionPoints.ts";

/** What the actions of the list of decision points work with. */
interface DecisionPointActionsOptions {
  sessionId: string;
  decisionPointNavigation: ReturnType<typeof useDecisionPoints>;
  /** The hint on the keys: “Lage passt” clicked with the mouse counts towards it. */
  keyHint: ReturnType<typeof useDecisionKeyHint>;
  /** The list's region: it takes the focus when a row goes with a decision taken back. */
  listRef: RefObject<HTMLElement | null>;
  /** Opens the dialog “Uhrzeit eintragen” for a file. */
  onEnterTime: (source: SourceView) => void;
}

/**
 * The mutation behind the rows of the task “Zu entscheiden” and what each row does with it: a decision point that is
 * settled (“Lage passt”, “Als Kontext führen”) moves the selection on to the next open one once it is stored; taking a
 * decision back says so to screen readers and keeps the focus in the list; “Uhr von … stimmt” sets the device's offset
 * to 0; “Zu den Uhren” opens the task “Uhren”.
 *
 * @returns `decisionPointActions` for the rows (`DecisionPointRow`), `confirmPlace`, the function “Lage passt” and
 * `Mod+Enter` call, and `sessionChangeMutation`, whose error is shown above the list.
 */
export function useDecisionPointActionsMutation(options: DecisionPointActionsOptions) {
  const { t } = useLingui();
  const navigate = useNavigate();
  const { sessionId, decisionPointNavigation, keyHint, listRef } = options;
  const sessionChangeMutation = useSessionChangeMutation(sessionId);
  /** Makes a change and, once it is stored, moves on from the decision point it settled. */
  const settle = (decisionPoint: FileDecisionPoint, change: SessionChange) => {
    const moveOn = decisionPointNavigation.planMoveOn(decisionPoint.id);
    sessionChangeMutation.mutate(change, { onSuccess: moveOn });
  };
  const confirmPlace = (decisionPoint: FileDecisionPoint, isMouseClick: boolean) => {
    const { id, startPlainDateTimeMs } = decisionPoint.source;
    if (startPlainDateTimeMs === null) return;
    if (isMouseClick) keyHint.countMouseConfirmation();
    settle(decisionPoint, (platform) => platform.confirmPlacement(id, startPlainDateTimeMs));
  };
  const decisionPointActions: DecisionPointActions = {
    onOpen: (decisionPoint) => decisionPointNavigation.showDecisionPoint(decisionPoint),
    onEnterTime: options.onEnterTime,
    onKeepAsContext: (decisionPoint) =>
      settle(decisionPoint, (platform) => platform.setContext(contextKey.source(decisionPoint.source.id), true)),
    onConfirmPlace: confirmPlace,
    onTakeBack: (decisionPoint) => {
      const evidenceId = decisionPoint.source.decision?.evidenceId;
      if (evidenceId === undefined) return;
      sessionChangeMutation.mutate((platform) => platform.removeEvidence(evidenceId), {
        onSuccess: () => {
          announce(
            t({
              comment: "Read out after a decision on a file's place was taken back",
              message: "Entscheidung zurückgenommen.",
            }),
          );
          // The row and its link leave the list (or the filter “Entschieden”): the focus stays in the list.
          listRef.current?.focus();
        },
      });
    },
    onClockIsRight: (deviceId) => sessionChangeMutation.mutate((platform) => platform.setDeviceOffset(deviceId, 0)),
    onShowClocks: () => void navigate({ to: TIMELINE_TASK_PATHS.clocks, params: { sessionId } }),
  };
  return { decisionPointActions, confirmPlace, sessionChangeMutation };
}
