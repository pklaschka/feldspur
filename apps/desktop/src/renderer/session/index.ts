/**
 * Door of the `session` module: what more than one room shows of the whole session (the strip with the whole session,
 * scan pages with their frames, recordings that play along the time, the overlays of the montage). See `README.md`.
 */
export {
  formatPercent,
  getAxisDurationMs,
  getAxisFraction,
  getAxisRange,
  getContentRange,
  getPlainDateTimeMsAtAxisFraction,
  getTickPlainDateTimeMsList,
  toHourMinutePlainTimeString,
  type AxisRange,
} from "./axisRange.ts";
export { Minimap } from "./Minimap.tsx";
export type { MinimapSeekDirection } from "./SeekableMinimapLine.tsx";
export { formatMoment } from "./moment.ts";
export { getMinimapMarks } from "./minimapMarks.ts";
export { drawMontageOverlay, getMontageIdBox } from "./montage/montageOverlay.ts";
export { findShotIndexAt, getOverlayFrameAt } from "./montage/overlayFrameAt.ts";
export { findMediaMsAtPlayhead, getPlainDateTimeMsAtMediaMs } from "./placement.ts";
export { findUnsyncedDeviceOf, isPlacementUncertain } from "./placementCertainty.ts";
export { Playhead } from "./Playhead.tsx";
export { getPlayableRecordings, stopSounds, syncSounds, type PlayableRecording } from "./sounds.ts";
export { UnplayableRecordingStatus } from "./UnplayableRecordingStatus.tsx";
export { useDraft } from "./useDraft.ts";
export {
  getFileDiaryEntryFrameBox,
  getShownDiaryEntryFrameBox,
  type DiaryEntryFrameBox,
} from "./scan/diaryEntryFrameBox.ts";
export {
  DIARY_ENTRY_FRAME_NUDGE_DIRECTIONS,
  type DiaryEntryFrameEditMode,
  type DiaryEntryFrameNudgeKey,
} from "./scan/diaryEntryFrameEditModes.ts";
export {
  DIARY_ENTRY_FRAME_EDIT_ATTRIBUTE,
  DIARY_ENTRY_FRAME_KEY_ATTRIBUTE,
  findDiaryEntryFrameByKey,
  getDiaryEntryFrameKey,
} from "./scan/DiaryEntryFrameOutline.tsx";
export { DiaryEntryFrameOutlines, type DiaryEntryFrameOutlinesEditing } from "./scan/DiaryEntryFrameOutlines.tsx";
export {
  findMainScanIdOfDiaryEntry,
  findScanPageOfDiaryEntryFrame,
  getDiaryEntryFrameFlagText,
  getDiaryEntryFramesOnScanPage,
  type DiaryEntryFrameOnScanPage,
} from "./scan/diaryEntryFramesOnScanPage.ts";
export { ScanPagePicture, type ScanPagePictureProps } from "./scan/ScanPagePicture.tsx";
export { ShownScanPagePicture, useShownScanPageAspectRatio } from "./scan/ShownScanPagePicture.tsx";
