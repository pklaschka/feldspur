import type { ScanPageView, SourceView } from "../../../../../shared/api/index.ts";

/** A further image of a scan page, shown as a page of its own: upright, as the session lists none for it. */
export function getScanPageOfFurtherImage(furtherImage: SourceView): ScanPageView {
  return {
    sourceId: furtherImage.id,
    scanPageIndex: 0,
    diaryPageLabel: null,
    ownDiaryPageLabel: null,
    isScanSpread: false,
    rotationDegrees: 0,
    hasNoDiaryEntry: false,
    diaryEntryIds: [],
    continuedDiaryEntryIds: [],
    state: "done",
  };
}
