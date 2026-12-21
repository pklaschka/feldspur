/**
 * Where the focus goes when the selection of the task “Zu entscheiden” jumps to another point (a decision was stored,
 * `N` was pressed): onto the sidebar of a contradiction, or onto the row of the list. The one who moves the selection
 * asks for it here; the sidebar and the list each look, once they are drawn anew, whether the wish is theirs.
 */
import { useSyncExternalStore } from "react";

/** A wish for the focus: the point to focus (`null`: no point is left, the list itself), numbered so each one counts. */
interface DecisionPointFocusRequest {
  pointId: string | null;
  serial: number;
}

let currentRequest: DecisionPointFocusRequest | null = null;
const listeners = new Set<() => void>();

/**
 * Asks for the focus on a point once it is shown.
 *
 * @param pointId The point the selection moved to; `null` when none is left and the list should take the focus.
 */
export function requestDecisionPointFocus(pointId: string | null): void {
  currentRequest = { pointId, serial: (currentRequest?.serial ?? 0) + 1 };
  for (const listener of listeners) listener();
}

/**
 * Takes the wish, so that only one place answers it.
 *
 * @returns Whether there was a wish for exactly this point (`null`: for the list) that nobody has answered yet.
 */
export function takeDecisionPointFocusRequest(pointId: string | null): boolean {
  if (currentRequest?.pointId !== pointId) return false;
  currentRequest = null;
  return true;
}

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => listeners.delete(listener);
};

/**
 * The number of the current wish, for an effect to depend on: it changes with every `requestDecisionPointFocus`.
 *
 * @returns 0 while nobody wishes anything.
 */
export function useDecisionPointFocusSerial(): number {
  return useSyncExternalStore(subscribe, () => currentRequest?.serial ?? 0);
}
