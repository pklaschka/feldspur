/**
 * How far the task “Tagebuch” has come: the number on its tab and in its tooltip, in the head of the diary's track, in
 * “Die Zeitachse steht.” and in the list “Offen”.
 */
import type { ScanPageView, SessionView, SourceView } from "../../../../../shared/api/index.ts";
import type { Track } from "../tracks.ts";

/** How many scan pages the scans of one diary have, and how many of them are still open. */
export interface ScanPageCounts {
  /** All scan pages of the scans. */
  scanPageCount: number;
  /** Those not yet sorted (`ScanPageView.state` `open`). */
  openScanPageCount: number;
}

/** How many scan pages a track of the diary holds, for its header (`getScanPageCounts`); nothing for another track. */
export function getTrackScanPageCounts(track: Track, sessionView: SessionView) {
  return track.device?.sourceKind === "diary" ? getScanPageCounts(sessionView.scanPages, track.sources) : undefined;
}

/**
 * Whether a scan page (“Scanseite”) is not yet sorted: it has no frame and is not marked as empty, or an entry with a
 * time starts on it and has no time yet (`ScanPageView.state` `open`, decided by the main process).
 */
export function isOpenScanPage(scanPage: ScanPageView): boolean {
  return scanPage.state === "open";
}

/**
 * The number of scan pages not yet sorted (`isOpenScanPage`).
 *
 * @returns How many scan pages of the session's diary scans are still open; 0 when none is.
 */
export function countOpenScanPages(sessionView: SessionView): number {
  return sessionView.scanPages.filter(isOpenScanPage).length;
}

/**
 * Counts the scan pages of some scans, such as those of one diary for the head of its track (“6 Scanseiten”,
 * “3 Scanseiten offen”).
 *
 * @param scanPages All scan pages of the session (`SessionView.scanPages`).
 * @param scans The scans whose pages count; other files are passed over.
 */
function getScanPageCounts(
  scanPages: readonly ScanPageView[],
  scans: readonly Pick<SourceView, "id">[],
): ScanPageCounts {
  const scanIds = new Set(scans.map((scan) => scan.id));
  const scanPagesOfScans = scanPages.filter((scanPage) => scanIds.has(scanPage.sourceId));
  return {
    scanPageCount: scanPagesOfScans.length,
    openScanPageCount: scanPagesOfScans.filter(isOpenScanPage).length,
  };
}
