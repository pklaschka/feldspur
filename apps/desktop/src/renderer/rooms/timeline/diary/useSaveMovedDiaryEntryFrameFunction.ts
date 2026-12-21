import type { RotationDegrees } from "@feldspur/core/model";
import { useLingui } from "@lingui/react/macro";
import { announce } from "../../../ui/index.ts";
import { getFileDiaryEntryFrameBox, type DiaryEntryFrameBox } from "./diaryEntryFrameEdit.ts";
import { findDiaryEntryFrameByKey } from "./DiaryEntryFrameOutline.tsx";
import type { DiaryEntryFrameOnScanPage } from "./scanPages.ts";

/**
 * Saving a frame that was moved or resized on a scan page (what `useDiaryEntryFrameEditing` commits): the box on the
 * page as shown goes into the coordinates of the file, and once it is saved, screen readers hear that the frame changed.
 *
 * @param frames The frames on the scan page (`getDiaryEntryFramesOnScanPage`).
 * @param onMoveDiaryEntryFrame Saves a frame in the coordinates of the file; resolves once it is saved.
 * @returns The function that saves the frame with the given key (`getDiaryEntryFrameKey`) at a box on the page as shown.
 */
export function useSaveMovedDiaryEntryFrameFunction(
  frames: readonly DiaryEntryFrameOnScanPage[],
  rotationDegrees: RotationDegrees,
  onMoveDiaryEntryFrame: (
    diaryEntryId: string,
    frameIndex: number,
    fileDiaryEntryFrameBox: DiaryEntryFrameBox,
  ) => Promise<unknown>,
) {
  const { t } = useLingui();
  return async (frameKey: string, shownDiaryEntryFrameBox: DiaryEntryFrameBox) => {
    const frame = findDiaryEntryFrameByKey(frames, frameKey);
    if (!frame) return;
    await onMoveDiaryEntryFrame(
      frame.diaryEntry.id,
      frame.frameIndex,
      getFileDiaryEntryFrameBox(shownDiaryEntryFrameBox, rotationDegrees),
    );
    const diaryEntryLabel = frame.diaryEntry.label;
    announce(
      t({
        comment:
          "Announced to screen readers after a frame on a scan was moved or resized; {diaryEntryLabel} is the entry's short label such as “T-02 · 2”",
        message: `Rahmen von ${diaryEntryLabel} geändert.`,
      }),
    );
  };
}
