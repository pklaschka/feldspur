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
  toHourMinutePlainTimeString,
} from "./axisRange.ts";
export { findAnchoredDevice, findDeviceProposal, getDeviceClockState, getProposedClockState } from "./deviceClock.ts";
export {
  type DiaryEntryFrameOnScanPage,
  findMainScanIdOfDiaryEntry,
  findScanPageOfDiaryEntryFrame,
  getDiaryEntryFrameFlagText,
  getDiaryEntryFramesOnScanPage,
} from "./diaryEntryFramesOnScanPage.ts";
export { getFileFormatName, getFileNameWithoutExtension } from "./fileName.ts";
export {
  acceptsTimeEvidence,
  areEpisodesProvisional,
  getContextChoice,
  getTimedNeighbours,
  isRecording,
} from "./fileTasks.ts";
export {
  arePagesOfOnePDF,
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
export { getHighlightedParts, normalizeForComparing, splitNormalizedWords } from "./text.ts";
export { getTranscriptLinesOfRecording } from "./transcriptLines.ts";
