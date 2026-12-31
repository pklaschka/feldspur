/**
 * The middle of the task “Tagebuch” (`DiaryTask`): the place shown, a scan page or the entries without a scan.
 */
import { useState } from "react";
import type { DiaryEntryView, SessionView } from "../../../../shared/api.ts";
import type { useSessionChangeMutation } from "../useSessionChangeMutation.ts";
import { DiaryEntriesWithoutScanNote } from "./DiaryEntriesWithoutScanNote.tsx";
import { drawDiaryEntryFrame } from "./diaryTaskHandlers.ts";
import { PageNumberingSheet } from "./pageNumbering/PageNumberingSheet.tsx";
import { findNeighbourScanPage, getScanPagesOfScan, hasFollowingScansOfDevice, type DiaryPlace } from "./scanPages.ts";
import { ScanPageWorkspace, type ScanPageWorkspaceProps } from "./scanPage/ScanPageWorkspace.tsx";
import type { useDiaryEntryCreateMutation } from "../../../files/index.ts";
import type { DiaryPlaceInAddress } from "./useDiaryPlace.ts";
import type { ExtraFrame } from "./diaryEntryFrames/useExtraFrame.ts";

/** Properties of `ShownDiaryPlace`. */
export interface ShownDiaryPlaceProps {
  sessionView: SessionView;
  /** The place shown. */
  place: DiaryPlace;
  /** The entries of that place in reading order (`getDiaryEntriesAtPlace`). */
  diaryEntries: readonly DiaryEntryView[];
  diaryPlace: DiaryPlaceInAddress;
  /** “Weiteren Rahmen ziehen” (`useExtraFrame`): whose the next frame drawn is. */
  extraFrame: ExtraFrame;
  /** The mutation for every change but creating an entry; its error shows in the right column. */
  changeMutation: ReturnType<typeof useSessionChangeMutation>;
  /** The mutation that creates entries; its error shows in the right column. */
  createMutation: ReturnType<typeof useDiaryEntryCreateMutation>;
  /** An entry was created by a frame drawn: its card takes the focus once. */
  onFreshDiaryEntryChange: (diaryEntryId: string) => void;
}

/**
 * For a scan page its workspace (`ScanPageWorkspace`, anew per scan page) and, while it is open, the sheet
 * “Seitenzählung von …” of its scan; for the entries without a scan a sentence (`DiaryEntriesWithoutScanNote`). Keeps
 * across scan pages what does not belong to one: the magnifier stays on until it is switched off, and the sheet stays
 * open within its scan. A frame drawn becomes a new entry or a further frame (`drawDiaryEntryFrame`).
 */
export function ShownDiaryPlace(props: ShownDiaryPlaceProps) {
  const { sessionView, place, diaryPlace, extraFrame, changeMutation } = props;
  // The link “Seitenzählung…” while its sheet is open below it; `null` while it is closed.
  const [pageNumberingLink, setPageNumberingLink] = useState<HTMLElement | null>(null);
  // The magnifier stays on from one scan page to the next, until it is switched off.
  const [isMagnifierOn, setMagnifierOn] = useState(false);
  if (place.kind !== "scanPage") return <DiaryEntriesWithoutScanNote />;
  return (
    <>
      <ScanPageWorkspace
        // Zoom and the half of a double page shown belong to one scan page: each starts with the whole page.
        key={`${place.scan.id}#${place.scanPage.scanPageIndex}`}
        place={place}
        diaryEntries={props.diaryEntries}
        selectedDiaryEntryId={diaryPlace.selectedDiaryEntryId}
        onSelectDiaryEntry={diaryPlace.selectDiaryEntry}
        onShowNeighbour={getNeighbourHandlers(sessionView, place, diaryPlace.showScanPage)}
        onDrawDiaryEntryFrame={(fileDiaryEntryFrameBox) => drawDiaryEntryFrame(place, fileDiaryEntryFrameBox, props)}
        extraFrameDiaryEntry={extraFrame.extraFrameDiaryEntry}
        onStopExtraFrame={extraFrame.stopExtraFrame}
        onChange={(change) => changeMutation.mutateAsync(change).catch(() => undefined)}
        onOpenPageNumbering={setPageNumberingLink}
        isMagnifierOn={isMagnifierOn}
        onToggleMagnifier={() => setMagnifierOn(!isMagnifierOn)}
      />
      {pageNumberingLink && (
        <PageNumberingSheet
          key={place.scan.id}
          scan={place.scan}
          scanPages={getScanPagesOfScan(sessionView, place.scan.id)}
          link={pageNumberingLink}
          hasFollowingScans={hasFollowingScansOfDevice(sessionView, place.scan)}
          onChange={(change) => changeMutation.mutate(change)}
          onClose={() => setPageNumberingLink(null)}
        />
      )}
    </>
  );
}

/** What ‹ and › above a scan page do: show the scan page before or after it, where there is one. */
function getNeighbourHandlers(
  sessionView: SessionView,
  place: Extract<DiaryPlace, { kind: "scanPage" }>,
  showScanPage: DiaryPlaceInAddress["showScanPage"],
): ScanPageWorkspaceProps["onShowNeighbour"] {
  const previousScanPage = findNeighbourScanPage(sessionView, place.scanPage, "previous");
  const nextScanPage = findNeighbourScanPage(sessionView, place.scanPage, "next");
  return {
    previous: previousScanPage ? () => showScanPage(previousScanPage) : undefined,
    next: nextScanPage ? () => showScanPage(nextScanPage) : undefined,
  };
}
