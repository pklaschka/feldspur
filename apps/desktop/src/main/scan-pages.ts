/**
 * Scan pages (= „Scanseiten“) of diary scans: their numbering (= „Seitenzählung“), whether no entry stands on one,
 * and how far one is turned. What is entered is stored per page (`ScanPage`, `ProjectStore.updateScanPage`); the
 * labels counted on from it are computed in `packages/core/src/diary-page-labels.ts`.
 *
 * Called from `ipc/review.ts` (channels `diary:…`) for the task “Tagebuch” in the room “Zeitachse”. Without Electron,
 * so it can be tested directly. All functions return the session id, so the caller can build the new view.
 */
import {
  getFirstDiaryPageLabelsOfFollowingScans,
  countDiaryPagesInLabel,
  getDiaryScansInListOrder,
  isPDFName,
  isRotationDegrees,
  type Id,
  type ProjectStore,
  type Source,
} from "@feldspur/core";
import { defineErrors, type ErrorsOf, input, state } from "@feldspur/core/errors";
import type { ScanPageLabelInput } from "../shared/api.ts";

const E = defineErrors("main/scan-pages", {
  notDiaryScan: state<{ label: string }>(),
  scanPageIndex: input<{ scanPageIndex: number }>(),
  diaryPageLabelTooLong: input<{ maxLength: number }>(),
  rotationDegrees: input(),
  scanPageCountUnknown: state<{ label: string }>(),
});
/** Errors from this module; their texts live in `apps/desktop/src/renderer/errors/texts/`. */
export type ScanPagesErrors = ErrorsOf<typeof E>;

/** The longest label a scan page takes; a label is a page's name (“A12–A13”), not a sentence. */
const MAX_DIARY_PAGE_LABEL_LENGTH = 40;

/** A diary scan (main file, not a further image of a page), or the error that it is none. */
function requireDiaryScan(store: ProjectStore, sourceId: Id): Source {
  const source = store.getSource(sourceId);
  if (source.kind !== "diary" || source.mainImageId) throw E.notDiaryScan({ label: source.label });
  return source;
}

/**
 * How many scan pages a scan has: 1 for an image, the page count read from a PDF, at least 1 (a PDF read as having no
 * page still shows as one scan page, saying in its place that it cannot be shown; it would vanish from the list else).
 *
 * @param scanPageCounts The session's known PDF page counts (`ProjectStore.getScanPageCounts`).
 * @returns null for a PDF whose pages are not counted yet.
 */
export function getScanPageCount(source: Source, scanPageCounts: ReadonlyMap<Id, number>): number | null {
  if (!isPDFName(source.fileName)) return 1;
  const scanPageCount = scanPageCounts.get(source.id);
  return scanPageCount === undefined ? null : Math.max(1, scanPageCount);
}

/** A scan page index that lies on the scan; a PDF whose pages are not counted yet takes any. */
function requireScanPageIndex(store: ProjectStore, source: Source, scanPageIndex: number): void {
  const scanPageCount = getScanPageCount(source, store.getScanPageCounts(source.sessionId));
  if (
    !Number.isInteger(scanPageIndex) ||
    scanPageIndex < 0 ||
    (scanPageCount !== null && scanPageIndex >= scanPageCount)
  )
    throw E.scanPageIndex({ scanPageIndex });
}

/** A label as stored: trimmed, null if empty. */
function toOwnDiaryPageLabel(typedLabel: string | null): string | null {
  const ownDiaryPageLabel = typedLabel?.trim() || null;
  if (ownDiaryPageLabel && ownDiaryPageLabel.length > MAX_DIARY_PAGE_LABEL_LENGTH)
    throw E.diaryPageLabelTooLong({ maxLength: MAX_DIARY_PAGE_LABEL_LENGTH });
  return ownDiaryPageLabel;
}

/**
 * Set the numbering of a scan's pages (= „Seitenzählung … Übernehmen“), all in one step. A range as label (“6–7”) makes
 * its page a double page, a single number (“4”) a single page, whatever `isScanSpread` says; other labels keep it.
 *
 * @param scanPageLabelInputs Per scan page what is entered; scan pages not named keep what they have.
 */
export function setScanPageNumbering(
  store: ProjectStore,
  sourceId: Id,
  scanPageLabelInputs: readonly ScanPageLabelInput[],
): Id {
  const source = requireDiaryScan(store, sourceId);
  store.transaction(() => {
    for (const scanPageLabelInput of scanPageLabelInputs) {
      requireScanPageIndex(store, source, scanPageLabelInput.scanPageIndex);
      const ownDiaryPageLabel = toOwnDiaryPageLabel(scanPageLabelInput.ownDiaryPageLabel);
      // A label names the diary page: when it says one diary page or two, that decides.
      const diaryPageCountInLabel = ownDiaryPageLabel === null ? null : countDiaryPagesInLabel(ownDiaryPageLabel);
      const isScanSpread =
        diaryPageCountInLabel === null ? scanPageLabelInput.isScanSpread : diaryPageCountInLabel === 2;
      store.updateScanPage(sourceId, scanPageLabelInput.scanPageIndex, { ownDiaryPageLabel, isScanSpread });
    }
  });
  return source.sessionId;
}

/**
 * Count on in the following scans of the same device (= „In den folgenden Scans weiterzählen“): each following scan's
 * first page gets the label that comes after the last page of the scan before it, as in one notebook. Labels entered
 * further into a following scan stay. “Following” as the task lists the scans (`getDiaryScansInListOrder`).
 */
export function continueScanPageNumbering(store: ProjectStore, sourceId: Id): Id {
  const source = requireDiaryScan(store, sourceId);
  const scanPageCounts = store.getScanPageCounts(source.sessionId);
  const scanPages = store.listScanPages(source.sessionId);
  const toLabelledScanInput = (scan: Source) => {
    const scanPageCount = getScanPageCount(scan, scanPageCounts);
    if (scanPageCount === null) throw E.scanPageCountUnknown({ label: scan.label });
    return { id: scan.id, scanPages: scanPages.filter((scanPage) => scanPage.sourceId === scan.id), scanPageCount };
  };
  // The scans after this one of the same notebook (device), as the task “Tagebuch” lists them. Collecting always puts
  // a file under a device, and no step of the app takes it away again (a device is deleted only once it holds no
  // file), so a diary scan without device comes only from a project file edited elsewhere. Such a scan counts as a
  // notebook of its own: it counts on into nothing, rather than into every other scan without device.
  const diaryScans = getDiaryScansInListOrder(store.listSources(source.sessionId));
  const following = diaryScans
    .slice(diaryScans.findIndex((scan) => scan.id === source.id) + 1)
    .filter((scan) => source.deviceId !== null && scan.deviceId === source.deviceId);
  const continued = getFirstDiaryPageLabelsOfFollowingScans(
    toLabelledScanInput(source),
    following.map(toLabelledScanInput),
  );
  store.transaction(() => {
    for (const { id, ownDiaryPageLabel, isScanSpread } of continued)
      store.updateScanPage(id, 0, { ownDiaryPageLabel, isScanSpread });
  });
  return source.sessionId;
}

/** Note that no entry stands on a scan page (= „Auf dieser Scanseite steht kein Eintrag“), or take it back. */
export function setScanPageHasNoDiaryEntry(
  store: ProjectStore,
  sourceId: Id,
  scanPageIndex: number,
  hasNoDiaryEntry: boolean,
): Id {
  const source = requireDiaryScan(store, sourceId);
  requireScanPageIndex(store, source, scanPageIndex);
  store.updateScanPage(sourceId, scanPageIndex, { hasNoDiaryEntry });
  return source.sessionId;
}

/**
 * Turn a scan page (= „Scan um 90° drehen“). Frames stay as stored, in the coordinates of the file.
 *
 * @param rotationDegrees How far the page is turned clockwise, in degrees: 0, 90, 180 or 270.
 */
export function setScanPageRotation(
  store: ProjectStore,
  sourceId: Id,
  scanPageIndex: number,
  rotationDegrees: number,
): Id {
  const source = requireDiaryScan(store, sourceId);
  requireScanPageIndex(store, source, scanPageIndex);
  if (!isRotationDegrees(rotationDegrees)) throw E.rotationDegrees();
  store.updateScanPage(sourceId, scanPageIndex, { rotationDegrees });
  return source.sessionId;
}
