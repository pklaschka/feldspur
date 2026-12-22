/**
 * The frames of the entries on a scan page, each where it is drawn right now.
 */
import type { RotationDegrees } from "@feldspur/core/model";
import { getShownDiaryEntryFrameBox, type DiaryEntryFrameBox } from "./diaryEntryFrameBox.ts";
import type { DiaryEntryFrameNudgeKey } from "./diaryEntryFrameEditModes.ts";
import { DiaryEntryFrameOutline, getDiaryEntryFrameKey } from "./DiaryEntryFrameOutline.tsx";
import type { DiaryEntryFrameOnScanPage } from "./diaryEntryFramesOnScanPage.ts";

/** How the frames on a scan page are edited; all boxes are in the coordinates of the page as shown. */
export interface DiaryEntryFrameOutlinesEditing {
  /** Where a frame is drawn right now: while it is dragged or nudged, and until its saved form is back. */
  getCurrentShownDiaryEntryFrameBox: (frameKey: string, savedBox: DiaryEntryFrameBox) => DiaryEntryFrameBox;
  /** An arrow key on a frame's flag: it moves or, with `isResizing`, changes its size; saved by `commitNudge`. */
  nudge: (frameKey: string, savedBox: DiaryEntryFrameBox, key: DiaryEntryFrameNudgeKey, isResizing: boolean) => void;
  /** The arrow key was let go: saves the frame where the key presses left it. */
  commitNudge: (frameKey: string, savedBox: DiaryEntryFrameBox) => void;
  /** Delete on a frame's flag. */
  removeDiaryEntryFrame: (frame: DiaryEntryFrameOnScanPage) => void;
}

/** Properties of `DiaryEntryFrameOutlines`. */
export interface DiaryEntryFrameOutlinesProps {
  /** The frames on the scan page (`getDiaryEntryFramesOnScanPage`), in reading order. */
  frames: readonly DiaryEntryFrameOnScanPage[];
  rotationDegrees: RotationDegrees;
  /** Moving, resizing and removing frames; left out where frames are only shown. */
  editing?: DiaryEntryFrameOutlinesEditing;
  selectedDiaryEntryId: string | null;
  onSelectDiaryEntry: (diaryEntryId: string) => void;
}

/**
 * One `DiaryEntryFrameOutline` per frame on the scan page, on the page as shown: where it is saved, or, while it is
 * dragged or nudged, where it goes. A click on a flag selects the entry. With `editing`, the frame of the selected
 * entry carries the handles, the arrow keys on a flag move or resize its frame, and Delete removes it. Render it inside
 * the page as shown; its pointer handling, where frames are edited, finds flag and handles by their attributes.
 */
export function DiaryEntryFrameOutlines(props: DiaryEntryFrameOutlinesProps) {
  const { editing } = props;
  return props.frames.map((frame) => {
    const frameKey = getDiaryEntryFrameKey(frame);
    const savedShownDiaryEntryFrameBox = getShownDiaryEntryFrameBox(frame.frame, props.rotationDegrees);
    return (
      <DiaryEntryFrameOutline
        key={frameKey}
        frameOnScanPage={frame}
        shownDiaryEntryFrameBox={
          editing?.getCurrentShownDiaryEntryFrameBox(frameKey, savedShownDiaryEntryFrameBox) ??
          savedShownDiaryEntryFrameBox
        }
        isSelected={frame.diaryEntry.id === props.selectedDiaryEntryId}
        onSelect={() => props.onSelectDiaryEntry(frame.diaryEntry.id)}
        editing={
          editing && {
            onNudge: (key, isResizing) => editing.nudge(frameKey, savedShownDiaryEntryFrameBox, key, isResizing),
            onNudgeEnd: () => editing.commitNudge(frameKey, savedShownDiaryEntryFrameBox),
            onRemove: () => editing.removeDiaryEntryFrame(frame),
          }
        }
      />
    );
  });
}
