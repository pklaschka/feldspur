/**
 * Where the focus goes when the selection of the task “Zu entscheiden” jumps to another decision point (a decision was
 * stored, `N` was pressed): onto the sidebar of a contradiction, or onto the row of the list. Whatever moves the
 * selection requests the focus here; the sidebar and the list each check, once they have re-rendered, whether the
 * request is for them.
 */
import { useSyncExternalStore } from "react";

/**
 * A wish for the focus: the decision point to focus (`null`: no decision point is left, the list itself), numbered so
 * each one counts.
 */
interface DecisionPointFocusRequest {
  decisionPointId: string | null;
  serial: number;
}

const listeners = new Set<() => void>();

let currentRequest: DecisionPointFocusRequest | null = null;

/**
 * Asks for the focus on a decision point once it is shown.
 *
 * @param decisionPointId The decision point the selection moved to; `null` when none is left and the list should take
 *   the focus.
 */
export function requestDecisionPointFocus(decisionPointId: string | null): void {
  currentRequest = { decisionPointId, serial: (currentRequest?.serial ?? 0) + 1 };
  for (const listener of listeners) listener();
}

/**
 * The number of the current wish, for an effect to depend on: it changes with every `requestDecisionPointFocus`.
 *
 * @returns 0 while nobody wishes anything.
 */
export function useDecisionPointFocusSerial(): number {
  return useSyncExternalStore(subscribe, () => currentRequest?.serial ?? 0);
}

/**
 * Takes the wish, so that only one place answers it.
 *
 * @returns Whether there was a wish for exactly this decision point (`null`: for the list) that nobody has answered
 *   yet.
 */
export function takeDecisionPointFocusRequest(decisionPointId: string | null): boolean {
  if (currentRequest?.decisionPointId !== decisionPointId) return false;
  currentRequest = null;
  return true;
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}
