/** Door of the `platform` module: the UI's seam to the outside. Structure and rules in `README.md` next to it. */
export { getAnalysisErrorQuery, getAnalysisRunQuery, setAnalysisError } from "./analysis.ts";
export { getVolumeLevelsMeasurementQuery, resetVolumeLevelsMeasurement } from "./volume-measurement.ts";
export { getBridge } from "./bridge.ts";
export { getCollectedQuery, getCollectingQuery, keepOtherDate, setCollected, type Collected } from "./collecting.ts";
export {
  FILE_CHECK_MUTATION_KEY,
  getFileCheckOutcomeQuery,
  getFileCheckRunQuery,
  setFileCheckOutcome,
  type FileCheckOutcome,
} from "./file-check.ts";
export { PlatformProvider, usePlatform } from "./context.tsx";
export { findAnchoredDevice, findDeviceProposal, getDeviceClockState, getProposedClockState } from "./device-clock.ts";
export {
  createExportStandIns,
  createMockPlatform,
  createTranscriptionStandIns,
  type ExportStandInOptions,
} from "./mocks/index.ts";
export {
  EXPORT_FOLDER_CHECK_MUTATION_KEY,
  EXPORT_RUN_MUTATION_KEY,
  type ExportFolderCheckOutcome,
  getExportFolderCheckOutcomeQuery,
  getExportFolderCheckRunQuery,
  getExportRunQuery,
  getExportStatusQuery,
  getLastViewedInPreviewPlainDateTimeMsQuery,
  getMontageVideoBytesPerHourQuery,
  getProjectExportDefaultsQuery,
  getProjectExportOutcomeQuery,
  getProjectExportOverviewQuery,
  getSessionExportOutcomeQuery,
  getSessionExportOverviewQuery,
  setExportFolderCheckOutcome,
  setLastViewedInPreviewPlainDateTimeMs,
  setProjectExportDefaultsInCache,
  setProjectExportOutcome,
  setSessionExportOutcome,
} from "./export/index.ts";
export {
  MediaAddressProvider,
  MontageVideoImageRenderer,
  type PaintPDFPage,
  PDFPagePainterProvider,
  renderImageRefJPEG,
  useMediaAddress,
  usePDFPagePainter,
  useUncachedMediaAddress,
} from "./images/index.ts";
export { SOURCE_KIND_ICON } from "./kinds.ts";
export { onPosition, playback, usePlayback } from "./playback.ts";
export {
  applyVolume,
  createVolumeRouting,
  getAppliedVolumeOfSource,
  releaseVolume,
  setListeningGain,
  type VolumeRouting,
} from "./volume/index.ts";
export type { Platform } from "./platform.ts";
export {
  getBackupsQuery,
  getChangeLogQuery,
  getCitationQuery,
  createQueryClient,
  getEnvelopesQuery,
  getReadEnvelopeQuery,
  getHistoryQuery,
  invalidateEnvelopes,
  invalidateProjectOriginals,
  getProjectOriginalsQuery,
  getProjectOverviewQuery,
  getProjectQuery,
  getRecentProjectsQuery,
  getResearchersQuery,
  getSessionPreviewQuery,
  getSessionViewQuery,
  getWaveformPeaksQuery,
  setProject,
  setProjectOriginals,
  setResearchers,
  setSessionView,
  invalidateOtherSessionViews,
  invalidateSessionView,
  removeSessionQueries,
} from "./queries.ts";
export {
  countSearchedWordsSideBySide,
  findBestSearchedPlace,
  getTextFromSearchedPlace,
  shortenTextBefore,
  type SearchedPlace,
} from "./searchedPlace.ts";
export { getHighlightedParts, normalizeForComparing, splitNormalizedWords } from "./text.ts";
export { createRoomStore, resetRoomStores } from "./roomStore.ts";
export { setPendingUndoMessageText, takePendingUndoMessageText, type UndoMessageText } from "./undoMessageText.ts";
export { countOpenWork, type OpenWorkItem, type OpenWorkContext, type OpenWorkGroup } from "./openWork.ts";
export { SessionOpenWorkProvider, useSessionOpenWork } from "./sessionOpenWork.ts";
export { askBeforeLosingText, PROJECT_SWITCH_META, useSaveBeforeWindowCloses } from "./windowClosing.ts";
export { readStored, resetOneTimeHints, useOneTimeHint, writeStored } from "./storage/index.ts";
