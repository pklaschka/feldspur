/**
 * What the task “Tagebuch” shows, worked out from the session's view: the scans with their scan pages for the list at
 * the left, the place the address names (a scan page, or the entries without a scan), and the entries of that place.
 * Pure calculation, tested in `apps/desktop/test/renderer/rooms/timeline/tasks/diary/diary-scan-pages.test.ts`.
 */
import type { DiaryEntryView, ScanPageView, SessionView, SourceView } from "../../../../../shared/api/index.ts";
import { isOpenScanPage } from "./diaryProgress.ts";
import type { DiaryTaskSearch } from "./diaryTaskSearch.ts";
import { findScanPageOfDiaryEntryFrame } from "../../../../model/index.ts";

/** A diary scan with its scan pages, in the order of the pages: one group of the list at the left. */
export interface ScanGroup {
  /** The scan: an image or a PDF. */
  scan: SourceView;
  /** Its scan pages, from the first on; an image has one. */
  scanPages: ScanPageView[];
}

/**
 * What the task shows in its middle and at the right: one scan page with its entries, or, in the place of a scan
 * page, the entries that have none (“Ohne Scan”).
 */
export type DiaryPlace =
  | {
      kind: "scanPage";
      scan: SourceView;
      scanPage: ScanPageView;
      /** Where the scan page stands among those of its scan, counted from 1 (“Scanseite 1 von 5”). */
      numberInScan: number;
      /** How many scan pages the scan has. */
      scanPageCount: number;
    }
  | { kind: "withoutScan" };

/** The neighbours of a scan page across the scans of the session; the value is the step in that order. */
const SCAN_PAGE_NEIGHBOURS = {
  /** The scan page before (‹, Page Up). */
  previous: -1,
  /** The scan page after (›, Page Down). */
  next: 1,
} as const satisfies Record<string, number>;
/** A neighbour of a scan page: `"previous"` or `"next"`. */
export type ScanPageNeighbour = keyof typeof SCAN_PAGE_NEIGHBOURS;

/** The diary scans of a session with their scan pages, in the order the session's view lists the scan pages. */
export function getScanGroups(sessionView: SessionView): ScanGroup[] {
  const scanGroups = new Map<string, ScanGroup>();
  for (const scanPage of sessionView.scanPages) {
    let scanGroup = scanGroups.get(scanPage.sourceId);
    if (!scanGroup) {
      const scan = sessionView.sources.find((source) => source.id === scanPage.sourceId);
      if (!scan) continue;
      scanGroup = { scan, scanPages: [] };
      scanGroups.set(scanPage.sourceId, scanGroup);
    }
    scanGroup.scanPages.push(scanPage);
  }
  return [...scanGroups.values()];
}

/** The scan pages of one diary scan, in page order (as the session's view lists them). */
export function getScanPagesOfScan(sessionView: SessionView, scanId: string): ScanPageView[] {
  return sessionView.scanPages.filter((scanPage) => scanPage.sourceId === scanId);
}

/**
 * Whether more diary scans of the same device follow this one in the session, which “In den folgenden Scans
 * weiterzählen” counts on into. “Follow” as the list at the left shows them, which is the order the main process
 * counts on in (`getDiaryScansInListOrder`). A scan without device (only from a project file edited elsewhere) is a
 * notebook of its own and has none, as in `continueScanPageNumbering`.
 */
export function hasFollowingScansOfDevice(sessionView: SessionView, scan: SourceView): boolean {
  if (scan.deviceId === null) return false;
  const scanGroups = getScanGroups(sessionView);
  const scanIndex = scanGroups.findIndex((scanGroup) => scanGroup.scan.id === scan.id);
  if (scanIndex === -1) return false;
  return scanGroups.slice(scanIndex + 1).some((scanGroup) => scanGroup.scan.deviceId === scan.deviceId);
}

/** The entries that have no frame on any scan (“Eintrag ohne Scan”), in the order of the session's view. */
export function getDiaryEntriesWithoutScan(sessionView: SessionView): DiaryEntryView[] {
  return sessionView.diaryEntries.filter((diaryEntry) => diaryEntry.frames.length === 0);
}

/**
 * The place the task shows for an address: the scan page it names (`?scan=&scanPageIndex=`); else that of the selected
 * entry (`?diaryEntry=`: the page its first frame lies on, or “Ohne Scan” for an entry without one); else the first
 * scan page that is still open; else the first one; else the entries without a scan.
 *
 * @param search What stands after the `?`: the task's own values and the room's selected entry.
 * @returns `null` when the session has neither a diary scan nor an entry without one.
 */
export function findDiaryPlace(
  sessionView: SessionView,
  search: Pick<DiaryTaskSearch, "scan" | "scanPageIndex"> & { diaryEntry?: string },
): DiaryPlace | null {
  const { scanPages } = sessionView;
  const selectedDiaryEntry = sessionView.diaryEntries.find((diaryEntry) => diaryEntry.id === search.diaryEntry);
  const namedScanPage =
    search.scan === undefined
      ? undefined
      : scanPages.find(
          (scanPage) => scanPage.sourceId === search.scan && scanPage.scanPageIndex === (search.scanPageIndex ?? 0),
        );
  const firstFrame = selectedDiaryEntry?.frames[0];
  const scanPage =
    namedScanPage ??
    (firstFrame && findScanPageOfDiaryEntryFrame(sessionView, firstFrame)) ??
    (selectedDiaryEntry && !firstFrame ? undefined : (scanPages.find(isOpenScanPage) ?? scanPages[0]));
  if (!scanPage) {
    return selectedDiaryEntry || getDiaryEntriesWithoutScan(sessionView).length > 0 ? { kind: "withoutScan" } : null;
  }
  const scanGroup = getScanGroups(sessionView).find((group) => group.scan.id === scanPage.sourceId);
  if (!scanGroup) return null;
  return {
    kind: "scanPage",
    scan: scanGroup.scan,
    scanPage,
    numberInScan: scanGroup.scanPages.indexOf(scanPage) + 1,
    scanPageCount: scanGroup.scanPages.length,
  };
}

/**
 * The scan page before or after one, across the scans of the session (‹ and ›, Page Up and Page Down).
 *
 * @returns `null` at the first or last scan page.
 */
export function findNeighbourScanPage(
  sessionView: SessionView,
  scanPage: ScanPageView,
  neighbour: ScanPageNeighbour,
): ScanPageView | null {
  const positionInSession = sessionView.scanPages.indexOf(scanPage);
  return positionInSession === -1
    ? null
    : (sessionView.scanPages[positionInSession + SCAN_PAGE_NEIGHBOURS[neighbour]] ?? null);
}

/** The entries of a place, in reading order: those with a frame on the scan page, or those without a scan. */
export function getDiaryEntriesAtPlace(sessionView: SessionView, place: DiaryPlace): DiaryEntryView[] {
  if (place.kind === "withoutScan") return getDiaryEntriesWithoutScan(sessionView);
  const diaryEntriesById = new Map(sessionView.diaryEntries.map((diaryEntry) => [diaryEntry.id, diaryEntry]));
  return place.scanPage.diaryEntryIds.flatMap((diaryEntryId) => diaryEntriesById.get(diaryEntryId) ?? []);
}

/**
 * The entries a margin note may hang on (“Hängt an”): every entry „Mit Uhrzeit“ of the session but the note itself,
 * those of the same place first, each group in reading order.
 *
 * @param diaryEntriesAtPlace The entries of the place shown (`getDiaryEntriesAtPlace`).
 */
export function getMarginNoteTargets(
  sessionView: SessionView,
  diaryEntry: DiaryEntryView,
  diaryEntriesAtPlace: readonly DiaryEntryView[],
): DiaryEntryView[] {
  const isTarget = (candidate: DiaryEntryView) =>
    candidate.diaryEntryKind === "timed" && candidate.id !== diaryEntry.id;
  const targetsAtPlace = diaryEntriesAtPlace.filter(isTarget);
  const otherTargets = sessionView.diaryEntries.filter(
    (candidate) => isTarget(candidate) && !targetsAtPlace.includes(candidate),
  );
  return [...targetsAtPlace, ...otherTargets];
}
