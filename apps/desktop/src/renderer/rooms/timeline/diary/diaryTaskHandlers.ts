/**
 * What a handling in one column of the task “Tagebuch” does to the session and to the other columns (`DiaryTask`,
 * `ShownDiaryPlace`): drawing a frame, continuing an entry on the next scan page, “Weiteren Rahmen ziehen”, deleting
 * an entry, marking a scan page empty, paging in the list of scan pages.
 */
import type { DiaryEntryView, SessionView } from "../../../../shared/api.ts";
import { findScanPageOfDiaryEntryFrame, type DiaryEntryFrameBox } from "../../../session/index.ts";
import type { useSessionChangeMutation } from "../useSessionChangeMutation.ts";
import { getContinuationDiaryEntryFrameBox } from "./diaryEntryFrames/diaryEntryFrameEdit.ts";
import { getDiaryEntriesWithoutScan, type DiaryPlace } from "./scanPages.ts";
import type { ScanPageDiaryEntryListProps } from "./ScanPageDiaryEntryList.tsx";
import type { ScanPageListProps } from "./ScanPageList.tsx";
import type { useDiaryEntryCreateMutation } from "../../../files/index.ts";
import type { DiaryPlaceInAddress } from "./useDiaryPlace.ts";
import type { ExtraFrame } from "./diaryEntryFrames/useExtraFrame.ts";

/** What `drawDiaryEntryFrame` works with: the task's mutations, its place and “Weiteren Rahmen ziehen”. */
interface DrawDiaryEntryFrameOptions {
  diaryPlace: DiaryPlaceInAddress;
  extraFrame: ExtraFrame;
  /** Adds the frame to the entry of “Weiteren Rahmen ziehen”. */
  changeMutation: ReturnType<typeof useSessionChangeMutation>;
  /** Creates a new entry with the frame. */
  createMutation: ReturnType<typeof useDiaryEntryCreateMutation>;
  /** The entry just created: its card takes the focus once. */
  onFreshDiaryEntryChange: (diaryEntryId: string) => void;
}

/** What the right column does to the session and to the other columns. */
type ScanPageDiaryEntryListHandlers = Pick<
  ScanPageDiaryEntryListProps,
  "onContinueDiaryEntry" | "onDrawExtraFrame" | "onDeleteDiaryEntry" | "onMarkScanPageEmpty"
>;

/**
 * What a frame drawn on the scan page shown does: while “Weiteren Rahmen ziehen” is on, it becomes a further frame of
 * that entry, which is selected, and the mode ends (one frame per click on the link); otherwise it becomes a new entry,
 * which is selected and whose card takes the focus.
 *
 * @param fileDiaryEntryFrameBox The frame drawn, in the coordinates of the file.
 */
export function drawDiaryEntryFrame(
  scanPlace: Extract<DiaryPlace, { kind: "scanPage" }>,
  fileDiaryEntryFrameBox: DiaryEntryFrameBox,
  options: DrawDiaryEntryFrameOptions,
): void {
  const { diaryPlace, extraFrame, changeMutation, createMutation } = options;
  const { extraFrameDiaryEntry } = extraFrame;
  if (extraFrameDiaryEntry) {
    const { sourceId, scanPageIndex } = scanPlace.scanPage;
    changeMutation.mutate(
      (platform) =>
        platform.addDiaryEntryFrame(extraFrameDiaryEntry.id, sourceId, { ...fileDiaryEntryFrameBox, scanPageIndex }),
      {
        onSuccess: () => diaryPlace.selectDiaryEntry(extraFrameDiaryEntry.id),
      },
    );
    // One frame per “Weiteren Rahmen ziehen”: the frame after it is a new entry again.
    extraFrame.stopExtraFrame();
    return;
  }
  createMutation.mutate(
    (platform) =>
      platform.createDiaryEntry(scanPlace.scan.id, {
        ...fileDiaryEntryFrameBox,
        scanPageIndex: scanPlace.scanPage.scanPageIndex,
      }),
    {
      onSuccess: ({ diaryEntryId }) => {
        options.onFreshDiaryEntryChange(diaryEntryId);
        diaryPlace.selectDiaryEntry(diaryEntryId);
      },
    },
  );
}

/**
 * The handlers of the left column of the task “Tagebuch” (`ScanPageList`): a scan page shows it; the group “Ohne Scan”
 * shows the entries without a scan with the first one selected.
 */
export function getScanPageListHandlers(
  sessionView: SessionView,
  diaryPlace: DiaryPlaceInAddress,
): Pick<ScanPageListProps, "onShowScanPage" | "onShowDiaryEntriesWithoutScan"> {
  return {
    onShowScanPage: (scanPage) => diaryPlace.showScanPage(scanPage),
    onShowDiaryEntriesWithoutScan: () => {
      const firstDiaryEntryWithoutScan = getDiaryEntriesWithoutScan(sessionView)[0];
      if (firstDiaryEntryWithoutScan) diaryPlace.showDiaryEntryWithoutScan(firstDiaryEntryWithoutScan.id);
    },
  };
}

/**
 * The handlers of the right column of the task “Tagebuch” (`ScanPageDiaryEntryList`): “Ja, Rahmen auf S. 4
 * fortsetzen” puts a frame at the top of the next scan page and shows it with the entry still selected; “Weiteren
 * Rahmen ziehen” switches the mode on, or off again on the same entry; deleting an entry leaves its scan page shown;
 * “Auf dieser Scanseite steht kein Eintrag” and its way back mark the scan page shown.
 *
 * @param changeMutation The mutation all these changes go through; its error shows below the entries.
 */
export function getScanPageDiaryEntryListHandlers(
  sessionView: SessionView,
  place: DiaryPlace,
  diaryPlace: DiaryPlaceInAddress,
  extraFrame: ExtraFrame,
  changeMutation: ReturnType<typeof useSessionChangeMutation>,
): ScanPageDiaryEntryListHandlers {
  const continueDiaryEntry = (diaryEntry: DiaryEntryView) => {
    const { continuation } = diaryEntry;
    const lastFrame = diaryEntry.frames.at(-1);
    const lastScanPage = lastFrame && findScanPageOfDiaryEntryFrame(sessionView, lastFrame);
    const nextScanPage =
      continuation &&
      findScanPageOfDiaryEntryFrame(sessionView, {
        sourceId: continuation.nextSourceId,
        scanPageIndex: continuation.nextScanPageIndex,
      });
    if (!lastFrame || !lastScanPage || !nextScanPage) return;
    const fileDiaryEntryFrameBox = getContinuationDiaryEntryFrameBox(lastFrame, lastScanPage, nextScanPage);
    changeMutation.mutate(
      (platform) =>
        platform.addDiaryEntryFrame(diaryEntry.id, nextScanPage.sourceId, {
          ...fileDiaryEntryFrameBox,
          scanPageIndex: nextScanPage.scanPageIndex,
        }),
      // The next scan page is shown with the entry still selected: its new frame carries the handles to adjust it.
      { onSuccess: () => diaryPlace.showScanPage(nextScanPage, diaryEntry.id) },
    );
  };
  return {
    onContinueDiaryEntry: continueDiaryEntry,
    onDrawExtraFrame: (diaryEntry) =>
      extraFrame.extraFrameDiaryEntry?.id === diaryEntry.id
        ? extraFrame.stopExtraFrame()
        : extraFrame.startExtraFrame(diaryEntry),
    onDeleteDiaryEntry: (diaryEntry) =>
      changeMutation.mutate((platform) => platform.deleteDiaryEntry(diaryEntry.id), {
        onSuccess: () => diaryPlace.selectDiaryEntry(null),
      }),
    onMarkScanPageEmpty: (hasNoDiaryEntry) => {
      if (place.kind !== "scanPage") return;
      const { sourceId, scanPageIndex } = place.scanPage;
      changeMutation.mutate((platform) =>
        platform.setScanPageHasNoDiaryEntry(sourceId, scanPageIndex, hasNoDiaryEntry),
      );
    },
  };
}
