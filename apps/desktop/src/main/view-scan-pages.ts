/**
 * The session's scan pages (= „Scanseiten“) in its view (`view.ts`): every image or PDF page of every diary scan with
 * its label, what is entered for it, the entries framed on it and whether it is still open in the task “Tagebuch”.
 */
import type { DiaryEntryView, ScanPageState, ScanPageView } from "../shared/api.ts";
import { getLabelledScanPageOf, type SessionViewBasis } from "./view-basis.ts";

/** Key of a scan page in lookups: scan and page. */
const toScanPageKey = (sourceId: string, scanPageIndex: number) => `${sourceId}#${scanPageIndex}`;

/**
 * Open while the page has neither a frame nor is marked as empty, or while an entry “Mit Uhrzeit” begins on it without
 * a time.
 */
function getScanPageState(
  hasNoDiaryEntry: boolean,
  diaryEntriesHere: readonly DiaryEntryView[],
  beginsHere: (diaryEntry: DiaryEntryView) => boolean,
): ScanPageState {
  if (!diaryEntriesHere.length) return hasNoDiaryEntry ? "done" : "open";
  const hasUntimedDiaryEntry = diaryEntriesHere.some(
    (diaryEntry) => beginsHere(diaryEntry) && diaryEntry.kind === "timed" && diaryEntry.notedAtPlainTimeString === null,
  );
  return hasUntimedDiaryEntry ? "open" : "done";
}

/**
 * Every scan page of the session's diary scans, by scan (short label) and page.
 *
 * @param diaryEntryViews The entries in reading order (`getDiaryEntryViews`), for the entries on each page.
 */
export function getScanPageViews(basis: SessionViewBasis, diaryEntryViews: readonly DiaryEntryView[]): ScanPageView[] {
  const diaryEntriesByScanPage = new Map<string, DiaryEntryView[]>();
  const firstScanPageKeyByDiaryEntryId = new Map<string, string>();
  for (const diaryEntry of diaryEntryViews)
    for (const [frameIndex, frame] of diaryEntry.frames.entries()) {
      const scanPage = getLabelledScanPageOf(basis, frame);
      const key = toScanPageKey(scanPage.sourceId, scanPage.scanPageIndex);
      if (frameIndex === 0) firstScanPageKeyByDiaryEntryId.set(diaryEntry.id, key);
      const diaryEntriesHere = diaryEntriesByScanPage.get(key) ?? [];
      if (!diaryEntriesHere.includes(diaryEntry)) diaryEntriesByScanPage.set(key, [...diaryEntriesHere, diaryEntry]);
    }
  const scanPageByKey = new Map(
    basis.scanPages.map((scanPage) => [toScanPageKey(scanPage.sourceId, scanPage.scanPageIndex), scanPage]),
  );
  return [...basis.labelledScanPagesBySourceId].flatMap(([sourceId, labelledScanPages]) =>
    labelledScanPages.map((labelledScanPage): ScanPageView => {
      const key = toScanPageKey(sourceId, labelledScanPage.scanPageIndex);
      const scanPage = scanPageByKey.get(key);
      const diaryEntriesHere = diaryEntriesByScanPage.get(key) ?? [];
      const beginsHere = (diaryEntry: DiaryEntryView) => firstScanPageKeyByDiaryEntryId.get(diaryEntry.id) === key;
      const hasNoDiaryEntry = scanPage?.hasNoDiaryEntry ?? false;
      return {
        sourceId,
        scanPageIndex: labelledScanPage.scanPageIndex,
        diaryPageLabel: labelledScanPage.diaryPageLabel,
        ownDiaryPageLabel: scanPage?.ownDiaryPageLabel ?? null,
        isScanSpread: labelledScanPage.isScanSpread,
        rotationDegrees: scanPage?.rotationDegrees ?? 0,
        hasNoDiaryEntry,
        diaryEntryIds: diaryEntriesHere.map((diaryEntry) => diaryEntry.id),
        continuedDiaryEntryIds: diaryEntriesHere
          .filter((diaryEntry) => !beginsHere(diaryEntry))
          .map((diaryEntry) => diaryEntry.id),
        state: getScanPageState(hasNoDiaryEntry, diaryEntriesHere, beginsHere),
      };
    }),
  );
}
