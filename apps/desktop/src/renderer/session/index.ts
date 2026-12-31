/**
 * Door of the `session` module: what more than one room shows of the whole session (the minimap,
 * scan pages with their frames, recordings that play along the time). See `README.md`.
 */
export {
  findRecordingRange,
  getAudioSourceCandidatesOfSession,
  isAudioSourceAvailable,
  isRecordingCovering,
  type RecordingRange,
} from "./audioSources.ts";
export { getEnvelopePartShape, getEnvelopeShape, getLoudnessValueAt, type Envelope } from "./envelope.ts";
export {
  AudioSourceSelect,
  createVideoElementPlayback,
  KEY_STEP_DURATION_MS,
  LARGE_KEY_STEP_DURATION_MS,
  SEEK_KEY_TARGETS,
  type VideoElementPlayback,
  VideoLightbox,
  type VideoLightboxLoadState,
  type VideoLightboxPlayback,
} from "./video/index.ts";
export { getMinimapMarks, Minimap, type MinimapSeekDirection } from "./minimap/index.ts";
export { formatMoment, isAcrossDays } from "./moment.ts";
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
  DIARY_ENTRY_FRAME_EDIT_ATTRIBUTE,
  DIARY_ENTRY_FRAME_KEY_ATTRIBUTE,
  DIARY_ENTRY_FRAME_NUDGE_DIRECTIONS,
  type DiaryEntryFrameBox,
  type DiaryEntryFrameEditMode,
  type DiaryEntryFrameNudgeKey,
  DiaryEntryFrameOutlines,
  type DiaryEntryFrameOutlinesEditing,
  FilePictureLightbox,
  findDiaryEntryFrameByKey,
  getDiaryEntryFrameKey,
  getFileDiaryEntryFrameBox,
  getShownDiaryEntryFrameBox,
  ScanPagePicture,
  type ScanPagePictureProps,
  ShownScanPagePicture,
  useShownScanPageAspectRatio,
} from "./scan/index.ts";
