/**
 * Door of the `session` module: what more than one room shows of the whole session (the minimap,
 * scan pages with their frames, recordings that play along the time). See `README.md`.
 */
export {
  clampToRange,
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
export {
  findRecordingRange,
  getAudioSourceCandidatesOfSession,
  isAudioSourceAvailable,
  isRecordingCovering,
  type RecordingRange,
} from "./audioSources.ts";
export { getEnvelopePartShape, getEnvelopeShape, getLoudnessValueAt, type Envelope } from "./envelope.ts";
export { AudioSourceSelect } from "./video/AudioSourceSelect.tsx";
export { VideoLightbox } from "./video/VideoLightbox.tsx";
export type { VideoLightboxPlayback } from "./video/videoLightboxPlayback.ts";
export type { VideoLightboxLoadState } from "./video/videoLightboxTrouble.ts";
export { createVideoElementPlayback, type VideoElementPlayback } from "./video/videoElementPlayback.ts";
export { KEY_STEP_DURATION_MS, LARGE_KEY_STEP_DURATION_MS, SEEK_KEY_TARGETS } from "./video/recordingSeekKeys.ts";
export { Minimap } from "./Minimap.tsx";
export type { MinimapSeekDirection } from "./SeekableMinimapLine.tsx";
export { formatMoment, isAcrossDays } from "./moment.ts";
export { getMinimapMarks } from "./minimapMarks.ts";
export { findMediaMsAtPlayhead, getPlainDateTimeMsAtMediaMs } from "./placement.ts";
export { findUnsyncedDeviceOf, hasOpenConflict, isPlacementUncertain } from "./placementCertainty.ts";
export { Playhead } from "./Playhead.tsx";
export {
  findRecordingsAt,
  findRecordingsNear,
  getMediaSecondsAt,
  getPlayableRecordings,
  releaseSound,
  type PlayableRecording,
  type Sound,
} from "./sounds.ts";
export { keepSilentVideoInStep } from "./silentVideo.ts";
export { UnplayableRecordingStatus } from "./UnplayableRecordingStatus.tsx";
export { useAfterLeaving } from "./useAfterLeaving.ts";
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
export { FilePictureLightbox } from "./scan/FilePictureLightbox.tsx";
export { hasLightboxPicture } from "./scan/lightboxPictures.ts";
export { ScanPagePicture, type ScanPagePictureProps } from "./scan/ScanPagePicture.tsx";
export { ShownScanPagePicture, useShownScanPageAspectRatio } from "./scan/ShownScanPagePicture.tsx";
