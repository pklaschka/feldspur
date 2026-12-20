/**
 * How far the task “Tagebuch” has come: the number on its tab, in the tab's tooltip and, later, in “Die Zeitachse
 * steht.” and the list “Offen”.
 */
import type { SessionView } from "../../../../shared/api.ts";

/**
 * The number of scan pages (“Scanseiten”) not yet sorted: a page without a frame that is not marked as empty, or one on
 * which an entry with a time starts and has no time yet (`ScanPageView.state` `open`, decided by the main process).
 *
 * @returns How many scan pages of the session's diary scans are still open; 0 when none is.
 */
export function countOpenScanPages(sessionView: SessionView): number {
  return sessionView.scanPages.filter((scanPage) => scanPage.state === "open").length;
}
