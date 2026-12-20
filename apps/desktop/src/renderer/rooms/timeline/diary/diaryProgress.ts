/**
 * How far the task “Tagebuch” has come: the number on its tab, in the tab's tooltip and, later, in “Die Zeitachse
 * steht.” and the list “Offen”.
 */
import type { ScanPageView, SessionView, SourceView } from "../../../../shared/api.ts";

/**
 * The number of scan pages (“Scanseiten”) not yet sorted: a page without a frame that is not marked as empty, or one on
 * which an entry with a time starts and has no time yet (`ScanPageView.state` `open`, decided by the main process).
 *
 * @returns How many scan pages of the session's diary scans are still open; 0 when none is.
 */
export function countOpenScanPages(sessionView: SessionView): number {
  return sessionView.scanPages.filter((scanPage) => scanPage.state === "open").length;
}

/** How many scan pages the scans of one diary have, and how many of them are still open. */
export interface ScanPageCounts {
  /** All scan pages of the scans. */
  scanPageCount: number;
  /** Those not yet sorted (`ScanPageView.state` `open`). */
  openScanPageCount: number;
}

/**
 * Counts the scan pages of some scans, such as those of one diary for the head of its track (“6 Scanseiten”,
 * “3 Scanseiten offen”).
 *
 * @param scanPages All scan pages of the session (`SessionView.scanPages`).
 * @param scans The scans whose pages count; other files are passed over.
 */
export function getScanPageCounts(
  scanPages: readonly ScanPageView[],
  scans: readonly Pick<SourceView, "id">[],
): ScanPageCounts {
  const scanIds = new Set(scans.map((scan) => scan.id));
  const scanPagesOfScans = scanPages.filter((scanPage) => scanIds.has(scanPage.sourceId));
  return {
    scanPageCount: scanPagesOfScans.length,
    openScanPageCount: scanPagesOfScans.filter((scanPage) => scanPage.state === "open").length,
  };
}
