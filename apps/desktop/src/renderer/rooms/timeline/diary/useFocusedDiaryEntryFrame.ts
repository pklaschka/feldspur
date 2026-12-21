import { useState, type FocusEvent, type RefObject } from "react";
import { useCommand } from "../../../commands/index.ts";
import { TIMELINE_COMMANDS } from "../commands.ts";
import { DIARY_ENTRY_FRAME_KEY_ATTRIBUTE, findDiaryEntryFrameByKey } from "./DiaryEntryFrameOutline.tsx";
import type { DiaryEntryFrameOnScanPage } from "./scanPages.ts";

/**
 * The frame whose flag has the focus on a scan page, and removing a frame: Backspace (command `removeDiaryEntryFrame`)
 * removes the frame whose flag has the focus, as Delete on the flag does (`DiaryEntryFrameOutline`).
 *
 * @param frames The frames on the scan page (`getDiaryEntryFramesOnScanPage`).
 * @param stageRef The scrolling area around the page: it takes the focus of a removed frame's flag.
 * @param onRemoveDiaryEntryFrame Removes a frame of an entry.
 * @returns `focusedFrame` (`undefined` while no flag has the focus), `focusHandlers` for the page, which catch the focus
 *   of the flags on it, and `removeDiaryEntryFrame`, the function that removes a frame.
 */
export function useFocusedDiaryEntryFrame(
  frames: readonly DiaryEntryFrameOnScanPage[],
  stageRef: RefObject<HTMLElement | null>,
  onRemoveDiaryEntryFrame: (diaryEntryId: string, frameIndex: number) => void,
) {
  const [focusedFrameKey, setFocusedFrameKey] = useState<string | null>(null);
  const focusedFrame = findDiaryEntryFrameByKey(frames, focusedFrameKey);
  const removeDiaryEntryFrame = (frame: DiaryEntryFrameOnScanPage) => {
    // The flag goes with its frame: the scrolling area takes the focus, so it does not fall to the start of the page.
    stageRef.current?.focus();
    onRemoveDiaryEntryFrame(frame.diaryEntry.id, frame.frameIndex);
  };
  useCommand(
    TIMELINE_COMMANDS.removeDiaryEntryFrame,
    () => focusedFrame && removeDiaryEntryFrame(focusedFrame),
    focusedFrame !== undefined,
  );
  const focusHandlers = {
    onFocus: (event: FocusEvent<HTMLElement>) =>
      setFocusedFrameKey(event.target.getAttribute(DIARY_ENTRY_FRAME_KEY_ATTRIBUTE)),
    onBlur: () => setFocusedFrameKey(null),
  };
  return { focusedFrame, focusHandlers, removeDiaryEntryFrame };
}
