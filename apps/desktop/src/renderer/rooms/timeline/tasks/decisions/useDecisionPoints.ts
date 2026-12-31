import { useNavigate, useSearch } from "@tanstack/react-router";
import type { SessionView } from "../../../../../shared/api/index.ts";
import {
  findAdjacentOpenDecisionPoint,
  type DecisionPointStep,
  findDecisionPointOfFile,
  findFirstOpenDecisionPoint,
  getDecisionPoints,
  getOpenDecisionPointIdsAfter,
  type FileDecisionPoint,
} from "../decisionPoints.ts";
import { requestDecisionPointFocus } from "./decisionPointFocus.ts";

/**
 * The decision points of the task “Zu entscheiden” with the one that is open, and the ways the selection moves among
 * them. The decision point shown is the one of the file the address names (`?source=`), which is also the file selected
 * on the axis: opening a decision point selects its file there.
 *
 * @returns `decisionPoints` in the order of the list; `shownDecisionPoint` (or `null`); `showDecisionPoint`, which
 *   shows a decision point (`null`: none) and, with `takesFocus`, lets the focus follow; `stepToDecisionPoint` for
 *   “Nächster Punkt” (`"next"`) and back (`"previous"`), which answers whether there was a decision point to go to; and
 *   `planMoveOn`, called before a decision is stored: it answers a function that, given the session's new view, opens
 *   the next decision point still open in the order seen before.
 */
export function useDecisionPoints(sessionView: SessionView) {
  const navigate = useNavigate();
  const search: { source?: string } = useSearch({ strict: false });
  const decisionPoints = getDecisionPoints(sessionView);
  const shownDecisionPoint =
    search.source === undefined ? null : findDecisionPointOfFile(decisionPoints, search.source);
  const showDecisionPoint = (decisionPoint: FileDecisionPoint | null, takesFocus = false) => {
    void navigate({ to: ".", search: (previous) => ({ ...previous, source: decisionPoint?.id }), replace: true });
    if (takesFocus) requestDecisionPointFocus(decisionPoint?.id ?? null);
  };
  const stepToDecisionPoint = (step: DecisionPointStep): boolean => {
    const decisionPoint = findAdjacentOpenDecisionPoint(decisionPoints, search.source ?? null, step);
    if (decisionPoint) showDecisionPoint(decisionPoint, true);
    return decisionPoint !== null;
  };
  const planMoveOn = (decisionPointId: string) => {
    const orderedDecisionPointIds = getOpenDecisionPointIdsAfter(decisionPoints, decisionPointId);
    return (newSessionView: SessionView) =>
      showDecisionPoint(findFirstOpenDecisionPoint(orderedDecisionPointIds, getDecisionPoints(newSessionView)), true);
  };
  return { decisionPoints, shownDecisionPoint, showDecisionPoint, stepToDecisionPoint, planMoveOn };
}
