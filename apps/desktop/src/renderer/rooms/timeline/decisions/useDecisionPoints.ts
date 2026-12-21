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
 * The open point is the one of the file the address names (`?source=`), which is also the file selected on the axis:
 * opening a point selects its file there.
 *
 * @returns `points` in the order of the list; `openPoint` (or `null`); `showPoint`, which opens a point (`null`:
 *   none) and, with `takesFocus`, lets the focus follow; `stepToPoint` for “Nächster Punkt” (`"next"`) and back
 *   (`"previous"`), which answers whether there was a point to go to; and `planMoveOn`, called before a decision is
 *   stored: it answers a function that, given the session's new view, opens the next point still open in the order
 *   seen before.
 */
export function useDecisionPoints(sessionView: SessionView) {
  const navigate = useNavigate();
  const search: { source?: string } = useSearch({ strict: false });
  const points = getDecisionPoints(sessionView);
  const openPoint = search.source === undefined ? null : findDecisionPointOfFile(points, search.source);
  const showPoint = (point: FileDecisionPoint | null, takesFocus = false) => {
    void navigate({ to: ".", search: (previous) => ({ ...previous, source: point?.id }), replace: true });
    if (takesFocus) requestDecisionPointFocus(point?.id ?? null);
  };
  const stepToPoint = (step: DecisionPointStep): boolean => {
    const point = findAdjacentOpenDecisionPoint(points, search.source ?? null, step);
    if (point) showPoint(point, true);
    return point !== null;
  };
  const planMoveOn = (pointId: string) => {
    const orderedPointIds = getOpenDecisionPointIdsAfter(points, pointId);
    return (newSessionView: SessionView) =>
      showPoint(findFirstOpenDecisionPoint(orderedPointIds, getDecisionPoints(newSessionView)), true);
  };
  return { points, openPoint, showPoint, stepToPoint, planMoveOn };
}
