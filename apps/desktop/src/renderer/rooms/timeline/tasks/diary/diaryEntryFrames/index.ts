/** Door of `diaryEntryFrames`: the frames drawn on a scan page, one per entry. */
export {
  getContinuationDiaryEntryFrameBox,
  getDiaryEntryFrameBoxBetween,
  getExtraDiaryEntryFrameBox,
  isDiaryEntryFrameBoxLargeEnough,
} from "./diaryEntryFrameEdit.ts";
export { DrawnDiaryEntryFrame } from "./DrawnDiaryEntryFrame.tsx";
export { ExtraFrameNote } from "./ExtraFrameNote.tsx";
export {
  type DiaryEntryFrameEditing,
  type ScanPagePoint,
  useDiaryEntryFrameEditing,
} from "./useDiaryEntryFrameEditing.ts";
export { type ExtraFrame, useExtraFrame } from "./useExtraFrame.ts";
export { useFocusedDiaryEntryFrame } from "./useFocusedDiaryEntryFrame.ts";
export { useSaveMovedDiaryEntryFrameFunction } from "./useSaveMovedDiaryEntryFrameFunction.ts";
