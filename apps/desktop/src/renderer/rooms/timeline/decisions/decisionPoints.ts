/**
 * The points only the researcher can decide on the time axis (“Zu entscheiden”): contradictions between time evidence,
 * files without a time, uncertain positions. One source for the list, “Nächster Punkt” and the number on the tab.
 */
import type { SessionView } from "../../../../shared/api.ts";

/**
 * The number of points still to decide (“Punkte, die nur du entscheiden kannst”), as the tab of the task “Zu
 * entscheiden” and its tooltip show it.
 *
 * Gives 0 for now: the package that builds the task (stage 5, “Zu entscheiden”) fills this in from the points it
 * finds in the session's view; the tab, its tooltip and its key already read the number from here.
 *
 * @returns How many points of the session wait for a decision; 0 when none does.
 */
export function countOpenDecisionPoints(_sessionView: SessionView): number {
  return 0;
}
