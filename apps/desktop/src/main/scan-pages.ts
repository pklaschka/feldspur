/**
 * Scan pages (= „Scanseiten“) of diary scans: their numbering (= „Seitenzählung“), whether no entry stands on one,
 * and how far one is turned. What is entered is stored per page (`ScanPage`, `ProjectStore.updateScanPage`); the
 * labels counted on from it are computed in `packages/core/src/pages.ts`.
 *
 * Called from `ipc/review.ts` (channels `diary:…`) for the task “Tagebuch” in the room “Zeitachse”. Without Electron,
 * so it can be tested directly. All functions return the session id, so the caller can build the new view.
 */
import {
  getContinuedPageLabels,
  getDiaryScansInListOrder,
  getSpreadOfLabel,
  isPdfName,
  type Id,
  type ProjectStore,
  type PageRotationQuarterTurnsCW,
  type Source,
} from "@feldspur/core";
import { defineErrors, type ErrorsOf, input, state } from "@feldspur/core/errors";
import type { ScanPageNumberingInput } from "../shared/api.ts";

const E = defineErrors("main/scan-pages", {
  notDiaryScan: state<{ label: string }>(),
  pageIndex: input<{ pageIndex: number }>(),
  pageLabelTooLong: input<{ maxLength: number }>(),
  pageRotationQuarterTurnsCW: input(),
  pageCountUnknown: state<{ label: string }>(),
});
/** Errors from this module; their texts live in `apps/desktop/src/renderer/errors/texts/`. */
export type ScanPagesErrors = ErrorsOf<typeof E>;

/** The longest label a scan page takes; a label is a page's name (“A12–A13”), not a sentence. */
const MAX_PAGE_LABEL_LENGTH = 40;

/** A diary scan (main file, not a further image of a page), or the error that it is none. */
function requireDiaryScan(store: ProjectStore, sourceId: Id): Source {
  const source = store.getSource(sourceId);
  if (source.kind !== "diary" || source.partOf) throw E.notDiaryScan({ label: source.label });
  return source;
}

/**
 * How many scan pages a scan has: 1 for an image, the page count read from a PDF, at least 1 (a PDF read as having no
 * page still shows as one scan page, saying in its place that it cannot be shown; it would vanish from the list else).
 *
 * @param pageCounts The session's known PDF page counts (`ProjectStore.getScanPageCounts`).
 * @returns null for a PDF whose pages are not counted yet.
 */
export function getScanPageCount(source: Source, pageCounts: ReadonlyMap<Id, number>): number | null {
  if (!isPdfName(source.fileName)) return 1;
  const pageCount = pageCounts.get(source.id);
  return pageCount === undefined ? null : Math.max(1, pageCount);
}

/** A page index that lies on the scan; a PDF whose pages are not counted yet takes any. */
function requirePageIndex(store: ProjectStore, source: Source, pageIndex: number): void {
  const pageCount = getScanPageCount(source, store.getScanPageCounts(source.sessionId));
  if (!Number.isInteger(pageIndex) || pageIndex < 0 || (pageCount !== null && pageIndex >= pageCount))
    throw E.pageIndex({ pageIndex });
}

/** A label as stored: trimmed, null if empty. */
function toOwnPageLabel(typedLabel: string | null): string | null {
  const ownPageLabel = typedLabel?.trim() || null;
  if (ownPageLabel && ownPageLabel.length > MAX_PAGE_LABEL_LENGTH)
    throw E.pageLabelTooLong({ maxLength: MAX_PAGE_LABEL_LENGTH });
  return ownPageLabel;
}

/**
 * Set the numbering of a scan's pages (= „Seitenzählung … Übernehmen“), all in one step. A range as label (“6–7”)
 * makes its page a double page, a single number (“4”) a single page, whatever `isSpread` says; other labels keep it.
 *
 * @param pages Per scan page what is entered; pages not named keep what they have.
 */
export function setScanPageNumbering(store: ProjectStore, sourceId: Id, pages: readonly ScanPageNumberingInput[]): Id {
  const source = requireDiaryScan(store, sourceId);
  store.transaction(() => {
    for (const page of pages) {
      requirePageIndex(store, source, page.pageIndex);
      const ownPageLabel = toOwnPageLabel(page.ownPageLabel);
      // A label names the page: when it says one page or two, that decides.
      const isSpread = ownPageLabel === null ? page.isSpread : getSpreadOfLabel(ownPageLabel, page.isSpread);
      store.updateScanPage(sourceId, page.pageIndex, { ownPageLabel, isSpread });
    }
  });
  return source.sessionId;
}

/**
 * Count on in the following scans of the same device (= „In den folgenden Scans weiterzählen“): each following scan's
 * first page gets the label that comes after the last page of the scan before it, as in one notebook. Labels entered
 * further into a following scan stay. “Following” as the task lists the scans (`getDiaryScansInListOrder`).
 */
export function continuePageNumbering(store: ProjectStore, sourceId: Id): Id {
  const source = requireDiaryScan(store, sourceId);
  const pageCounts = store.getScanPageCounts(source.sessionId);
  const scanPages = store.listScanPages(source.sessionId);
  const toCountedScan = (scan: Source) => {
    const pageCount = getScanPageCount(scan, pageCounts);
    if (pageCount === null) throw E.pageCountUnknown({ label: scan.label });
    return { id: scan.id, scanPages: scanPages.filter((scanPage) => scanPage.sourceId === scan.id), pageCount };
  };
  // The scans after this one of the same notebook (device), as the task “Tagebuch” lists them. Collecting always puts
  // a file under a device, and no step of the app takes it away again (a device is deleted only once it holds no
  // file), so a diary scan without device comes only from a project file edited elsewhere. Such a scan counts as a
  // notebook of its own: it counts on into nothing, rather than into every other scan without device.
  const diaryScans = getDiaryScansInListOrder(store.listSources(source.sessionId));
  const following = diaryScans
    .slice(diaryScans.findIndex((scan) => scan.id === source.id) + 1)
    .filter((scan) => source.deviceId !== null && scan.deviceId === source.deviceId);
  const continued = getContinuedPageLabels(toCountedScan(source), following.map(toCountedScan));
  store.transaction(() => {
    for (const { id, ownPageLabel, isSpread } of continued) store.updateScanPage(id, 0, { ownPageLabel, isSpread });
  });
  return source.sessionId;
}

/** Note that no entry stands on a scan page (= „Auf dieser Scanseite steht kein Eintrag“), or take it back. */
export function setScanPageEmpty(store: ProjectStore, sourceId: Id, pageIndex: number, hasNoEntry: boolean): Id {
  const source = requireDiaryScan(store, sourceId);
  requirePageIndex(store, source, pageIndex);
  store.updateScanPage(sourceId, pageIndex, { hasNoEntry });
  return source.sessionId;
}

/** Whether a number is a turn a scan page can have (0 to 3 quarter turns clockwise). */
function isPageRotationQuarterTurnsCW(
  pageRotationQuarterTurnsCW: number,
): pageRotationQuarterTurnsCW is PageRotationQuarterTurnsCW {
  return (
    Number.isInteger(pageRotationQuarterTurnsCW) && pageRotationQuarterTurnsCW >= 0 && pageRotationQuarterTurnsCW <= 3
  );
}

/**
 * Turn a scan page (= „Scan um 90° drehen“). Frames stay as stored, in the coordinates of the file.
 *
 * @param pageRotationQuarterTurnsCW How far the page is turned clockwise, 0 to 3 quarter turns.
 */
export function setScanPageRotation(
  store: ProjectStore,
  sourceId: Id,
  pageIndex: number,
  pageRotationQuarterTurnsCW: number,
): Id {
  const source = requireDiaryScan(store, sourceId);
  requirePageIndex(store, source, pageIndex);
  if (!isPageRotationQuarterTurnsCW(pageRotationQuarterTurnsCW)) throw E.pageRotationQuarterTurnsCW();
  store.updateScanPage(sourceId, pageIndex, { pageRotationQuarterTurnsCW });
  return source.sessionId;
}
