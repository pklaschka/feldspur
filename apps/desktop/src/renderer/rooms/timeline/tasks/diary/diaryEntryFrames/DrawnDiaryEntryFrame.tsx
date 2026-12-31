/**
 * The frame being drawn with the pointer on a scan page in the task “Tagebuch” (`ShownScanPage`).
 */
import { toCSSVars } from "../../../../../ui/index.ts";
import type { DiaryEntryFrameBox } from "../../../../../session/index.ts";
import { formatPercent } from "../../../../../model/index.ts";
import styles from "./DrawnDiaryEntryFrame.module.css";

/** Properties of `DrawnDiaryEntryFrame`. */
export interface DrawnDiaryEntryFrameProps {
  /** Where the frame lies so far, on the page as shown. */
  shownDiaryEntryFrameBox: DiaryEntryFrameBox;
  /**
   * The flag while the frame belongs to an entry that has a frame already (“Weiteren Rahmen ziehen”): the entry's
   * number, as its other frames carry it; `null` while the frame drawn will be a new entry.
   */
  flagText: string | null;
}

/**
 * A dashed frame where the pointer draws a new one, in percent of the page as shown; with the entry's number as a flag
 * at the top left while it is a further frame of that entry. It catches no pointer: the page below handles the drawing.
 */
export function DrawnDiaryEntryFrame({ shownDiaryEntryFrameBox, flagText }: DrawnDiaryEntryFrameProps) {
  return (
    <span
      className={styles.drawnDiaryEntryFrame}
      style={toCSSVars({
        "frame-left": formatPercent(shownDiaryEntryFrameBox.x),
        "frame-top": formatPercent(shownDiaryEntryFrameBox.y),
        "frame-width": formatPercent(shownDiaryEntryFrameBox.width),
        "frame-height": formatPercent(shownDiaryEntryFrameBox.height),
      })}
    >
      {flagText !== null && <b className={styles.drawnFlag}>{flagText}</b>}
    </span>
  );
}
