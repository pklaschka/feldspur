/**
 * The part after the `?` that only the task “Zu entscheiden” reads (`/session/<session>/timeline/decisions`). Which
 * decision point is open is the room's `?source=` (the file the decision point is about), which is used alongside
 * these.
 */
import type { MessageDescriptor } from "@lingui/core";
import { msg } from "@lingui/core/macro";
import type { DecisionPointKind } from "./decisionPoints.ts";

/**
 * The values after the `?` that belong to the task “Zu entscheiden”. Without them the list shows every open decision
 * point.
 */
export interface DecisionsTaskSearch {
  /** Which decision points the list shows; missing: all still to decide. */
  filter?: DecisionPointFilter;
}

/**
 * The filters above the list of decision points, each with the name on its mark (“Alle 2 | Widerspruch 1 | ohne Uhrzeit
 * 1 | Entschieden 3” in the design). Without a filter the list shows all decision points still to decide (“Alle”). Each
 * key is the kind of decision point the filter shows (`DecisionPointKind`).
 */
export const DECISION_POINT_FILTERS = {
  // lingui-set comment="Filter mark above the list of decision points in the room “Zeitachse”, followed by a count"
  /** Contradictions between two pieces of time evidence. */
  conflict: msg`Widerspruch`,
  /** Files without a time. */
  untimed: msg`ohne Uhrzeit`,
  /** Uncertain positions the researcher confirms; the mark is only shown while there are any. */
  uncertain: msg`unsichere Lage`,
  /** Decision points already decided, to look at or take back. */
  decided: msg`Entschieden`,
  // lingui-reset
} as const satisfies Partial<Record<DecisionPointKind, MessageDescriptor>>;

/** A filter of the list of decision points: the keys of `DECISION_POINT_FILTERS`. */
export type DecisionPointFilter = keyof typeof DECISION_POINT_FILTERS;

/**
 * Reads the values of the task “Zu entscheiden” out of the raw values after the `?`; whatever does not fit is dropped.
 */
export function parseDecisionsTaskSearch(search: Record<string, unknown>): DecisionsTaskSearch {
  return isDecisionPointFilter(search.filter) ? { filter: search.filter } : {};
}

function isDecisionPointFilter(value: unknown): value is DecisionPointFilter {
  return typeof value === "string" && Object.hasOwn(DECISION_POINT_FILTERS, value);
}
