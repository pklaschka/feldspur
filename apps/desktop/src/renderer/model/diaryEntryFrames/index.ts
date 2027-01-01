/**
 * Door of `diaryEntryFrames`: the frames (“Rahmen”) of diary entries on a scan page: where they are, how they can be
 * edited.
 */
export {
  type DiaryEntryFrameBox,
  getFileDiaryEntryFrameBox,
  getShownDiaryEntryFrameBox,
  isTurnedSideways,
} from "./diaryEntryFrameBox.ts";
export {
  DIARY_ENTRY_FRAME_EDIT_MODES,
  DIARY_ENTRY_FRAME_HANDLES,
  DIARY_ENTRY_FRAME_NUDGE_DIRECTIONS,
  type DiaryEntryFrameEditMode,
  type DiaryEntryFrameNudgeKey,
  isDiaryEntryFrameNudgeKey,
} from "./diaryEntryFrameEditModes.ts";
export {
  type DiaryEntryFrameOnScanPage,
  findDiaryEntryFrameByKey,
  findMainScanIdOfDiaryEntry,
  findScanPageOfDiaryEntryFrame,
  getDiaryEntryFrameFlagText,
  getDiaryEntryFrameKey,
  getDiaryEntryFramesOnScanPage,
} from "./diaryEntryFramesOnScanPage.ts";
