import { useNavigate, useSearch } from "@tanstack/react-router";
import type { ScanPageView, SessionView } from "../../../../../shared/api/index.ts";
import type { DiaryTaskSearch } from "./diaryTaskSearch.ts";
import { findDiaryPlace, type DiaryPlace } from "./scanPages.ts";

/** What `useDiaryPlace` gives the task “Tagebuch”. */
export interface DiaryPlaceInAddress {
  /** What the task shows; `null` in a session with neither a diary scan nor an entry without one. */
  place: DiaryPlace | null;
  /** The entry the address names as selected (`?diaryEntry=`), if the session holds it; `null` otherwise. */
  selectedDiaryEntryId: string | null;
  /**
   * Shows a scan page (`?scan=&scanPageIndex=`).
   *
   * @param diaryEntryId The entry selected there afterwards; `null` for none.
   */
  showScanPage: (scanPage: Pick<ScanPageView, "sourceId" | "scanPageIndex">, diaryEntryId?: string | null) => void;
  /** Selects an entry of the place shown (`?diaryEntry=`), or none with `null`; the scan page stays. */
  selectDiaryEntry: (diaryEntryId: string | null) => void;
  /** Shows the entries without a scan, with one of them selected. */
  showDiaryEntryWithoutScan: (diaryEntryId: string) => void;
}

/**
 * Where the task “Tagebuch” stands, read from the address, and the ways to move it: the scan page shown
 * (`?scan=&scanPageIndex=`; without them the first open one) and the selected entry (`?diaryEntry=`, shared with the
 * time axis). Every other value after the `?` stays as it is (`?returnTo=`). Moving replaces the address instead of
 * adding a step to the window's history, as selecting a file on the axis does.
 */
export function useDiaryPlace(sessionView: SessionView): DiaryPlaceInAddress {
  const navigate = useNavigate();
  const search: DiaryTaskSearch & { diaryEntry?: string } = useSearch({ strict: false });
  const place = findDiaryPlace(sessionView, search);
  const selectedDiaryEntryId = sessionView.diaryEntries.some((diaryEntry) => diaryEntry.id === search.diaryEntry)
    ? (search.diaryEntry ?? null)
    : null;
  const setSearch = (changed: DiaryTaskSearch & { diaryEntry?: string }) => {
    leaveFocusedField();
    void navigate({ to: ".", search: (previous) => ({ ...previous, ...changed }), replace: true });
  };
  return {
    place,
    selectedDiaryEntryId,
    showScanPage: (scanPage, diaryEntryId = null) =>
      setSearch({
        scan: scanPage.sourceId,
        scanPageIndex: scanPage.scanPageIndex,
        diaryEntry: diaryEntryId ?? undefined,
      }),
    selectDiaryEntry: (diaryEntryId) => setSearch({ diaryEntry: diaryEntryId ?? undefined }),
    showDiaryEntryWithoutScan: (diaryEntryId) =>
      setSearch({ scan: undefined, scanPageIndex: undefined, diaryEntry: diaryEntryId }),
  };
}

/**
 * A field that still holds the focus saves when it is left. Paging takes it out of the document without the browser
 * reporting that reliably, so it is left on purpose before the address changes.
 */
function leaveFocusedField(): void {
  const focused = document.activeElement;
  if (focused instanceof HTMLElement && focused.matches("input, select, textarea")) focused.blur();
}
