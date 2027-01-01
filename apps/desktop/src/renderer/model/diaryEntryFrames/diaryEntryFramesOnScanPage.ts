/**
 * Which frames (“Rahmen”) of the diary entries lie on a scan page, and what stands on their flags. Pure calculation
 * from the session's view, tested in `apps/desktop/test/renderer/rooms/timeline/tasks/diary/diary-scan-pages.test.ts`.
 */
import type { DiaryEntryView, ScanPageView, SessionView, SourceView } from "../../../shared/api/index.ts";

/** A frame of an entry as the canvas of a scan page draws it. */
export interface DiaryEntryFrameOnScanPage {
  diaryEntry: DiaryEntryView;
  /** Which of the entry's frames this is (`DiaryEntryView.frames`), as the calls that change a frame name it. */
  frameIndex: number;
  /** The frame itself. */
  frame: DiaryEntryView["frames"][number];
  /**
   * Where the entry goes on after this frame, if it does: the label of the page its next frame lies on (“↪ weiter auf
   * S. 4”); `null` when the next frame has no page label; `undefined` when this is its last frame or the next one lies
   * on this same scan page.
   */
  continuedOnDiaryPageLabel: string | null | undefined;
  /** Whether it is asked if the entry goes on after this frame (“↪ S. 4?”): its last frame, and a question is open. */
  isContinuationAsked: boolean;
}

/** The frames on a scan page, entry by entry in reading order. */
export function getDiaryEntryFramesOnScanPage(
  diaryEntries: readonly DiaryEntryView[],
  scanPage: ScanPageView,
): DiaryEntryFrameOnScanPage[] {
  return diaryEntries.flatMap((diaryEntry) =>
    diaryEntry.frames.flatMap((frame, frameIndex) => {
      if (!isOnScanPage(frame, scanPage)) return [];
      const nextFrame = diaryEntry.frames[frameIndex + 1];
      const isLastFrame = nextFrame === undefined;
      return [
        {
          diaryEntry,
          frameIndex,
          frame,
          continuedOnDiaryPageLabel:
            nextFrame && !isOnScanPage(nextFrame, scanPage) ? nextFrame.diaryPageLabel : undefined,
          isContinuationAsked: isLastFrame && diaryEntry.continuation !== null,
        },
      ];
    }),
  );
}

/** The scan a diary entry begins on (`getMainScanId` of its first frame); `null` for an entry without a scan. */
export function findMainScanIdOfDiaryEntry(
  sources: readonly Pick<SourceView, "id" | "mainImageId">[],
  { frames: [firstFrame] }: Pick<DiaryEntryView, "frames">,
): string | null {
  return firstFrame ? getMainScanId(sources, firstFrame.sourceId) : null;
}

/** The scan page a frame lies on; `undefined` for a frame on a scan page the session's view does not list. */
export function findScanPageOfDiaryEntryFrame(
  sessionView: SessionView,
  frame: { sourceId: string; scanPageIndex?: number },
): ScanPageView | undefined {
  return sessionView.scanPages.find((scanPage) => isOnScanPage(frame, scanPage));
}

/**
 * The short text on the flag of a frame: the entry's number on its scan (“2” of “T-02 · 2”), for context the whole
 * label (“K 2”), as in the design.
 */
export function getDiaryEntryFrameFlagText(diaryEntry: DiaryEntryView): string {
  if (diaryEntry.diaryEntryKind === "context") return diaryEntry.label;
  return diaryEntry.label.split(" · ").at(-1) ?? diaryEntry.label;
}

/** The key of a frame as `DIARY_ENTRY_FRAME_KEY_ATTRIBUTE` holds it. */
export function getDiaryEntryFrameKey(frameOnScanPage: Pick<DiaryEntryFrameOnScanPage, "diaryEntry" | "frameIndex">) {
  return `${frameOnScanPage.diaryEntry.id}#${frameOnScanPage.frameIndex}`;
}

/** The frame whose key (`getDiaryEntryFrameKey`) is given, among those on a scan page; `undefined` for none. */
export function findDiaryEntryFrameByKey(
  frames: readonly DiaryEntryFrameOnScanPage[],
  frameKey: string | null | undefined,
): DiaryEntryFrameOnScanPage | undefined {
  return frames.find((frame) => getDiaryEntryFrameKey(frame) === frameKey);
}

/** Whether a scan page is the one a frame lies on. */
function isOnScanPage(frame: { sourceId: string; scanPageIndex?: number }, scanPage: ScanPageView) {
  return frame.sourceId === scanPage.sourceId && (frame.scanPageIndex ?? 0) === scanPage.scanPageIndex;
}

/** The scan a file belongs to: for a further image of a page (`mainImageId`) the scan of that page, else the file itself. */
function getMainScanId(sources: readonly Pick<SourceView, "id" | "mainImageId">[], sourceId: string): string {
  return sources.find((source) => source.id === sourceId)?.mainImageId ?? sourceId;
}
