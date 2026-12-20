/**
 * How far the task “Tagebuch” has come: the number on its tab, in the tab's tooltip and, later, in “Die Zeitachse
 * steht.” and the list “Offen”.
 */
import type { SessionView } from "../../../../shared/api.ts";

/**
 * The number of scan pages (“Scanseiten”) not yet sorted: a page without a frame that is not marked as empty, or one on
 * which an entry with a time starts and has no time yet (`ScanPageView.state` `open`).
 *
 * Gives 0 for now: the session's view does not know scan pages yet. The package that brings them to the view (stage 5,
 * diary) fills this in; the tab, its tooltip and its key already read the number from here.
 *
 * @returns How many scan pages of the session's diary scans are still open; 0 when none is.
 */
export function countOpenScanPages(_sessionView: SessionView): number {
  return 0;
}
