/** Door of `model`: questions about a session's data that more than one module asks, as pure functions. See `README.md`. */
export {
  type AxisRange,
  clampToRange,
  formatPercent,
  getAxisDurationMs,
  getAxisFraction,
  getAxisRange,
  getAxisRangeAround,
  getContentRange,
  getOverviewTickStepDurationMs,
  getPlainDateTimeMsAtAxisFraction,
  getTickPlainDateTimeMsList,
  isAcrossDays,
  isAcrossYears,
  toHourMinutePlainTimeString,
} from "./axisRange.ts";
export { findAnchoredDevice, findDeviceProposal, getDeviceClockState, getProposedClockState } from "./deviceClock.ts";
export { getFileFormatName, getNameInPath, getFileNameWithoutExtension } from "./fileName.ts";
export {
  acceptsTimeEvidence,
  areEpisodesProvisional,
  getContextChoice,
  getTimedNeighbours,
  hasTranscriptionSheet,
  isRecording,
} from "./fileTasks.ts";
export {
  arePagesOfOnePDF,
  findOpenedPictureIndex,
  getImageDescriptionOfLightboxPictures,
  getLightboxPictureKey,
  getLightboxPictures,
  getPictureThumbnailPagerRange,
  hasLightboxPicture,
  LIGHTBOX_PICTURE_STEPS,
  type LightboxPicture,
  type LightboxPictureStep,
} from "./lightboxPictures.ts";
export { findMediaMsAtPlayhead, getPlainDateTimeMsAtMediaMs } from "./placement.ts";
export { findUnsyncedDeviceOf, hasOpenConflict, isPlacementUncertain } from "./placementCertainty.ts";
export {
  findBasisFile,
  getEnteredPlainTimeString,
  getEvidenceInListOrder,
  getEvidenceTimes,
  isEnteredTimeEvidence,
} from "./placementEvidence.ts";
export {
  countSearchedWordsSideBySide,
  findBestSearchedPlace,
  getTextFromSearchedPlace,
  type SearchedPlace,
  shortenTextBefore,
} from "./searchedPlace.ts";
export { getHighlightedParts, normalizeForComparing, shortenText, splitNormalizedWords } from "./text.ts";
export { getTranscriptLinesOfRecording } from "./transcriptLines.ts";
export {
  DIARY_ENTRY_FRAME_EDIT_MODES,
  DIARY_ENTRY_FRAME_HANDLES,
  DIARY_ENTRY_FRAME_NUDGE_DIRECTIONS,
  type DiaryEntryFrameBox,
  type DiaryEntryFrameEditMode,
  type DiaryEntryFrameNudgeKey,
  type DiaryEntryFrameOnScanPage,
  findDiaryEntryFrameByKey,
  findMainScanIdOfDiaryEntry,
  findScanPageOfDiaryEntryFrame,
  getDiaryEntryFrameFlagText,
  getDiaryEntryFrameKey,
  getDiaryEntryFramesOnScanPage,
  getFileDiaryEntryFrameBox,
  getShownDiaryEntryFrameBox,
  isDiaryEntryFrameNudgeKey,
  isTurnedSideways,
} from "./diaryEntryFrames/index.ts";
export {
  getMinimapMarks,
  MINIMAP_SEEK_DIRECTIONS,
  type MinimapBar,
  type MinimapDot,
  type MinimapSeekDirection,
} from "./minimapMarks.ts";
export {
  type Envelope,
  findRecordingRange,
  findRecordingsAt,
  findRecordingsNear,
  findShotIndexAt,
  getAppliedVolumeOfSource,
  getAudioSourceCandidatesOfSession,
  getCandidateSources,
  getEnvelopePartShape,
  getEnvelopeShape,
  getLoudnessValueAt,
  getMediaSecondsAt,
  getMontagePreviewMediaBySourceId,
  getPlayableRecordings,
  isAudioSourceAvailable,
  isRecordingCovering,
  type PlayableRecording,
  type RecordingRange,
} from "./playback/index.ts";
export { isPlainTimeStringQuery, parsePlainTimeStringRange } from "./searchQuery.ts";
export { getTableKeys } from "./tableKeys.ts";
