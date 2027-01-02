/**
 * Door of the `session` module: what more than one room shows of the whole session (the minimap,
 * scan pages with their frames, recordings that play along the time). See `README.md`.
 */
export {
  AudioSourceSelect,
  createVideoElementPlayback,
  KEY_STEP_DURATION_MS,
  LARGE_KEY_STEP_DURATION_MS,
  PlaybackActionSign,
  type PlaybackActionSignControl,
  SEEK_KEY_TARGETS,
  usePlaybackActionSign,
  type VideoElementPlayback,
  VideoLightbox,
  type VideoLightboxLoadState,
  type VideoLightboxPlayback,
} from "./video/index.ts";
export { Minimap } from "./minimap/index.ts";
export { formatMoment } from "./moment.ts";
export { Playhead } from "./Playhead.tsx";
export { releaseSound, type Sound } from "./releaseSound.ts";
export { keepSilentVideoInStep } from "./silentVideo.ts";
export { UnplayableRecordingStatus } from "./UnplayableRecordingStatus.tsx";
export { useAfterLeaving } from "./useAfterLeaving.ts";
export { useDraft } from "./useDraft.ts";
export {
  DIARY_ENTRY_FRAME_EDIT_ATTRIBUTE,
  DIARY_ENTRY_FRAME_KEY_ATTRIBUTE,
  DiaryEntryFrameOutlines,
  type DiaryEntryFrameOutlinesEditing,
  FilePictureLightbox,
  ScanPagePicture,
  type ScanPagePictureProps,
  ShownScanPagePicture,
  useShownScanPageAspectRatio,
} from "./scan/index.ts";
