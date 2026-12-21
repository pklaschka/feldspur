import { useNavigate, useSearch } from "@tanstack/react-router";
import type { SessionView } from "../../../../shared/api.ts";
import {
  findAdjacentOpenDecisionPoint,
  type DecisionPointStep,
  findDecisionPointOfFile,
  findFirstOpenDecisionPoint,
  getDecisionPoints,
  getOpenDecisionPointIdsAfter,
  type FileDecisionPoint,
} from "./decisionPoints.ts";
import { requestDecisionPointFocus } from "./decisionPointFocus.ts";

/**
 * The points of the task “Zu entscheiden” with the one that is open, and the ways the selection moves among them.
 * The decision point shown is the one of the file the address names (`?source=`), which is also the file selected on the axis:
 * opening a point selects its file there.
 *
 * @returns `points` in the order of the list; `shownDecisionPoint` (or `null`); `showDecisionPoint`, which shows a decision point (`null`:
 *   none) and, with `takesFocus`, lets the focus follow; `stepToDecisionPoint` for “Nächster Punkt” (`"next"`) and back
 *   (`"previous"`), which answers whether there was a point to go to; and `planMoveOn`, called before a decision is
 *   stored: it answers a function that, given the session's new view, opens the next point still open in the order
 *   seen before.
 */
export function useDecisionPoints(sessionView: SessionView) {
  const navigate = useNavigate();
  const search: { source?: string } = useSearch({ strict: false });
  const points = getDecisionPoints(sessionView);
  const shownDecisionPoint = search.source === undefined ? null : findDecisionPointOfFile(points, search.source);
  const showDecisionPoint = (point: FileDecisionPoint | null, takesFocus = false) => {
    void navigate({ to: ".", search: (previous) => ({ ...previous, source: point?.id }), replace: true });
    if (takesFocus) requestDecisionPointFocus(point?.id ?? null);
  };
  const stepToDecisionPoint = (step: DecisionPointStep): boolean => {
    const point = findAdjacentOpenDecisionPoint(points, search.source ?? null, step);
    if (point) showDecisionPoint(point, true);
    return point !== null;
  };
  const planMoveOn = (pointId: string) => {
    const orderedPointIds = getOpenDecisionPointIdsAfter(points, pointId);
    return (newSessionView: SessionView) =>
      showDecisionPoint(findFirstOpenDecisionPoint(orderedPointIds, getDecisionPoints(newSessionView)), true);
  };
  return { points, shownDecisionPoint, showDecisionPoint, stepToDecisionPoint, planMoveOn };
}
