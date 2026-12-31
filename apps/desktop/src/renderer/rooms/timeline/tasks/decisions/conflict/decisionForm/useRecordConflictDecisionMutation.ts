import { useLingui } from "@lingui/react/macro";
import type { SessionView } from "../../../../../../../shared/api/index.ts";
import { announce } from "../../../../../../ui/index.ts";
import { useSessionChangeMutation } from "../../../../useSessionChangeMutation.ts";
import type { ConflictChoice } from "../conflictChoices.ts";
import { useDecisionKeyHint } from "../../DecisionKeyHint.tsx";
import type { DecisionPoint } from "../../../decisionPoints.ts";

/** How a decision on a contradiction is to be recorded. */
interface ConflictDecision {
  /** The piece of evidence that applies. */
  pickedChoice: ConflictChoice;
  /** The reason for the accompanying log, as typed. */
  reason: string;
  /** For a group: whether all its files are decided alike (the box “Für alle … gleich entscheiden”). */
  isForAll: boolean;
  /** Whether the button was clicked with the mouse; it counts towards the hint on the keys (`useDecisionKeyHint`). */
  isMouseClick: boolean;
}

/**
 * The mutation that records a decision on a contradiction (“Entscheidung festhalten”): for the one file, or for all
 * files of its group alike. Once stored, screen readers hear it, and the caller moves the selection on.
 *
 * @param onDecided Called with the session's new view once the decision is stored.
 * @returns `recordDecision`, the function the button and `Mod+Enter` call (it does nothing while the file has no place
 *   or a decision is on its way), and `recordDecisionMutation`, for its error and whether it runs.
 */
export function useRecordConflictDecisionMutation(
  decisionPoint: Extract<DecisionPoint, { kind: "conflict" }>,
  sessionId: string,
  onDecided: (sessionView: SessionView) => void,
) {
  const { t } = useLingui();
  const { source, group } = decisionPoint;
  const recordDecisionMutation = useSessionChangeMutation(sessionId);
  const keyHint = useDecisionKeyHint();
  const startPlainDateTimeMs = source.startPlainDateTimeMs;
  const recordDecision = ({ pickedChoice, reason, isForAll, isMouseClick }: ConflictDecision) => {
    if (startPlainDateTimeMs === null || recordDecisionMutation.isPending) return;
    if (isMouseClick) keyHint.countMouseConfirmation();
    const trimmedReason = reason.trim();
    recordDecisionMutation.mutate(
      group && isForAll
        ? (platform) =>
            platform.decideMany({
              sourceIds: decisionPoint.sources.map((groupSource) => groupSource.id),
              evidenceKind: pickedChoice.evidenceKind,
              reason: trimmedReason,
            })
        : (platform) =>
            platform.decidePlacement({
              sourceId: source.id,
              evidenceId: pickedChoice.evidenceId,
              expectedStartPlainDateTimeMs: startPlainDateTimeMs,
              reason: trimmedReason,
            }),
      {
        onSuccess: (newSessionView) => {
          announce(
            t({
              comment: "Read out after a decision on a contradiction was stored",
              message: "Entscheidung festgehalten.",
            }),
          );
          onDecided(newSessionView);
        },
      },
    );
  };
  return { recordDecision, recordDecisionMutation };
}
