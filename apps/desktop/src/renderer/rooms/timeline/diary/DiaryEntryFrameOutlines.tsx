/**
 * The frames of the entries on a scan page in the task “Tagebuch”, each where it is drawn right now (`ShownScanPage`).
 */
import type { RotationDegrees } from "@feldspur/core/model";
import { getShownDiaryEntryFrameBox } from "./diaryEntryFrameEdit.ts";
import { DiaryEntryFrameOutline, getDiaryEntryFrameKey } from "./DiaryEntryFrameOutline.tsx";
import type { DiaryEntryFrameOnScanPage } from "./scanPages.ts";
import type { DiaryEntryFrameEditing } from "./useDiaryEntryFrameEditing.ts";

/** Properties of `DiaryEntryFrameOutlines`. */
export interface DiaryEntryFrameOutlinesProps {
  /** The frames on the scan page (`getDiaryEntryFramesOnScanPage`), in reading order. */
  frames: readonly DiaryEntryFrameOnScanPage[];
  rotationDegrees: RotationDegrees;
  /** Moving and resizing frames: where each is drawn while it is dragged or nudged, and the arrow keys on its flag. */
  editing: DiaryEntryFrameEditing;
  selectedDiaryEntryId: string | null;
  onSelectDiaryEntry: (diaryEntryId: string) => void;
  /** Delete on a frame's flag. */
  onRemoveDiaryEntryFrame: (frame: DiaryEntryFrameOnScanPage) => void;
}

/**
 * One `DiaryEntryFrameOutline` per frame on the scan page, on the page as shown: where it is saved, or, while it is
 * dragged or nudged, where it goes. The frame of the selected entry carries the handles; the arrow keys on a flag move
 * or resize its frame, Delete removes it. Render it inside the page as shown, whose pointer handling finds flag and
 * handles by their attributes.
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
        shownDiaryEntryFrameBox={editing.getCurrentShownDiaryEntryFrameBox(frameKey, savedShownDiaryEntryFrameBox)}
        isSelected={frame.diaryEntry.id === props.selectedDiaryEntryId}
        onSelect={() => props.onSelectDiaryEntry(frame.diaryEntry.id)}
        onNudge={(key, isResizing) => editing.nudge(frameKey, savedShownDiaryEntryFrameBox, key, isResizing)}
        onNudgeEnd={() => editing.commitNudge(frameKey, savedShownDiaryEntryFrameBox)}
        onRemove={() => props.onRemoveDiaryEntryFrame(frame)}
      />
    );
  });
}
