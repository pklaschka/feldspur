/** Door of the `platform` module: the UI's seam to the outside. Structure and rules in `README.md` next to it. */
export { getAnalysisErrorQuery, getAnalysisRunQuery, setAnalysisError } from "./analysis.ts";
export { getVolumeLevelsMeasurementQuery, resetVolumeLevelsMeasurement } from "./volume/volume-measurement.ts";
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
export { createFakePlatform } from "./fakes/fake.ts";
export { createTranscriptionStandIns } from "./fakes/fakeTranscription.ts";
export { createExportStandIns, type ExportStandInOptions } from "./fakes/fakeExport.ts";
export {
  getProjectExportDefaultsQuery,
  getMontageVideoBytesPerHourQuery,
  setProjectExportDefaultsInCache,
} from "./export/projectExportDefaults.ts";
export {
  getExportStatusQuery,
  getLastViewedInPreviewPlainDateTimeMsQuery,
  getProjectExportOverviewQuery,
  getSessionExportOverviewQuery,
  setLastViewedInPreviewPlainDateTimeMs,
} from "./export/export.ts";
export {
  getExportFolderCheckOutcomeQuery,
  getExportFolderCheckRunQuery,
  EXPORT_FOLDER_CHECK_MUTATION_KEY,
  setExportFolderCheckOutcome,
  type ExportFolderCheckOutcome,
} from "./export/exportFolderCheck.ts";
export {
  getExportRunQuery,
  getProjectExportOutcomeQuery,
  getSessionExportOutcomeQuery,
  EXPORT_RUN_MUTATION_KEY,
  setProjectExportOutcome,
  setSessionExportOutcome,
} from "./export/exportRun.ts";
export { renderImageRefJPEG } from "./images/imageRefJPEG.ts";
export { MontageVideoImageRenderer } from "./images/MontageVideoImageRenderer.tsx";
export { SOURCE_KIND_ICON } from "./kinds.ts";
export { MediaAddressProvider, useMediaAddress, useUncachedMediaAddress } from "./images/media.tsx";
export { PDFPagePainterProvider, usePDFPagePainter, type PaintPDFPage } from "./images/pdfPages.tsx";
export { onPosition, playback, usePlayback } from "./playback.ts";
export {
  applyVolume,
  createVolumeRouting,
  getAppliedVolumeOfSource,
  releaseVolume,
  setListeningGain,
  type VolumeRouting,
} from "./volume/volumeRouting.ts";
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
export { readStored, writeStored } from "./storage/stored.ts";
export { resetOneTimeHints, useOneTimeHint } from "./storage/oneTimeHint.ts";
