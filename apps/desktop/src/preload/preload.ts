/**
 * Bridge between UI and main process. Electron loads this script before the UI (see `createWindow` in
 * `apps/desktop/src/main/main.ts`); it provides `window.feldspur`, nothing else from Node or Electron.
 *
 * Every method of the interface (`FeldspurApi`, `apps/desktop/src/shared/api/index.ts`) passes its call unchanged to the
 * channel of the same name in `IPC`; the reply comes from `apps/desktop/src/main/ipc/`. Apart from unpacking the reply
 * (`call`) there is no logic here.
 * The `on…` methods go the other way: the main process reports progress or asks the UI to draw something; they return a
 * function for unsubscribing.
 */
import { contextBridge, ipcRenderer, webUtils } from "electron";
import { encodeWire } from "@feldspur/core/errors";
import type { ImageRef, MontageFormat, OverlayFrame, OverlayHeader } from "@feldspur/media";
import {
  IPC,
  type CallArgs,
  type CallChannel,
  type CallReply,
  type IpcReply,
  type FeldspurApi,
  type AnalysisRun,
  type Collecting,
  type FileCheckRun,
  type ExportFolderCheckRun,
  type ExportRun,
  type VolumeLevelsMeasurement,
} from "../shared/api/index.ts";

const api: FeldspurApi = {
  newProject: () => call(IPC.newProject),
  openProject: () => call(IPC.openProject),
  getRecentProjects: () => call(IPC.getRecentProjects),
  openRecent: (path) => call(IPC.openRecent, path),
  forgetRecent: (path) => call(IPC.forgetRecent, path),
  rememberPlace: (projectPath, place) => call(IPC.rememberPlace, projectPath, place),
  takePendingExternalOpenError: () => call(IPC.takePendingExternalOpenError),
  getResearchers: () => call(IPC.getResearchers),
  addResearcher: (input) => call(IPC.addResearcher, input),
  updateResearcher: (id, input) => call(IPC.updateResearcher, id, input),
  removeResearcher: (id) => call(IPC.removeResearcher, id),
  setResearcherPresent: (researcherId, sessionId, present) =>
    call(IPC.setResearcherPresent, researcherId, sessionId, present),
  getBackups: () => call(IPC.getBackups),
  createBackup: () => call(IPC.createBackup),
  chooseBackupCopyPath: (suggestedPath) => call(IPC.chooseBackupCopyPath, suggestedPath),
  openBackupCopy: (request) => call(IPC.openBackupCopy, request),
  showBackupFolder: () => call(IPC.showBackupFolder),
  getCitationInfo: () => call(IPC.getCitationInfo),
  lookupCitationDoi: () => call(IPC.lookupCitationDoi),
  cancelCitationLookup: () => call(IPC.cancelCitationLookup),
  copyText: (text) => call(IPC.copyText, text),
  copyTable: (html, text) => call(IPC.copyTable, html, text),
  openCitationLink: (url) => call(IPC.openCitationLink, url),
  setMenu: (menus) => call(IPC.setMenu, menus),
  setNativeTexts: (texts) => call(IPC.setNativeTexts, texts),
  rememberUILocale: (locale) => call(IPC.rememberUILocale, locale),
  setWindowBackgroundColor: (hexColor) => call(IPC.setWindowBackgroundColor, hexColor),
  onMenuCommand: (callback) => {
    const listener = (_event: unknown, id: string) => callback(id);
    ipcRenderer.on(IPC.menuCommand, listener);
    return () => ipcRenderer.removeListener(IPC.menuCommand, listener);
  },
  onExternalOpenFailed: (callback) => {
    const listener = () => callback();
    ipcRenderer.on(IPC.externalOpenFailed, listener);
    return () => ipcRenderer.removeListener(IPC.externalOpenFailed, listener);
  },
  onWindowClosing: (saveTyped) => {
    const listener = (_event: unknown, attemptNumber: number) => {
      const answer = (isEverythingSaved: boolean) =>
        ipcRenderer.send(IPC.windowSaved, attemptNumber, isEverythingSaved);
      saveTyped().then(answer, () => answer(false));
    };
    ipcRenderer.on(IPC.windowClosing, listener);
    return () => ipcRenderer.removeListener(IPC.windowClosing, listener);
  },
  editText: (action) => call(IPC.editText, action),
  getCurrentProject: () => call(IPC.getCurrentProject),
  createSession: (input) => call(IPC.createSession, input),
  getSession: (id) => call(IPC.getSession, id),
  pickFiles: (what) => call(IPC.pickFiles, what),
  importPaths: (id, paths) => call(IPC.importPaths, id, paths),
  cancelImport: (id) => call(IPC.cancelImport, id),
  getCollecting: () => call(IPC.getCollecting),
  onCollecting: (callback) => {
    const listener = (_event: unknown, collecting: Collecting | null) => callback(collecting);
    ipcRenderer.on(IPC.collecting, listener);
    return () => ipcRenderer.removeListener(IPC.collecting, listener);
  },
  setAsReferenceClock: (id) => call(IPC.setAsReferenceClock, id),
  setDeviceUTC: (id, timestampsAreUTC) => call(IPC.setDeviceUTC, id, timestampsAreUTC),
  setDeviceTimeZone: (id, tz) => call(IPC.setDeviceTimeZone, id, tz),
  setDeviceDateShift: (id, days) => call(IPC.setDeviceDateShift, id, days),
  setDeviceStampMeaning: (id, stampMeaning) => call(IPC.setDeviceStampMeaning, id, stampMeaning),
  rereadDevice: (id) => call(IPC.rereadDevice, id),
  clearDeviceChecks: (id) => call(IPC.clearDeviceChecks, id),
  renameDevice: (id, label) => call(IPC.renameDevice, id, label),
  updateSession: (id, patch) => call(IPC.updateSession, id, patch),
  deleteSession: (id) => call(IPC.deleteSession, id),
  removeSource: (id) => call(IPC.removeSource, id),
  moveSource: (id, target) => call(IPC.moveSource, id, target),
  removeSources: (ids) => call(IPC.removeSources, ids),
  moveSources: (ids, target) => call(IPC.moveSources, ids, target),
  moveSourcesToSession: (ids, target) => call(IPC.moveSourcesToSession, ids, target),
  setSourcesKind: (ids, sourceKind) => call(IPC.setSourcesKind, ids, sourceKind),
  mergeDevices: (from, into) => call(IPC.mergeDevices, from, into),
  removeDevice: (id) => call(IPC.removeDevice, id),
  setDevicePerson: (id, personId) => call(IPC.setDevicePerson, id, personId),
  setMainImage: (id, mainImageId) => call(IPC.setMainImage, id, mainImageId),
  stackPhotos: (sourceIdsTopFirst) => call(IPC.stackPhotos, sourceIdsTopFirst),
  setPhotoStackMainImage: (sourceId) => call(IPC.setPhotoStackMainImage, sourceId),
  setSourceKind: (id, sourceKind) => call(IPC.setSourceKind, id, sourceKind),
  setImageDescription: (sourceId, imageDescription) => call(IPC.setImageDescription, sourceId, imageDescription),
  setFollows: (id, prevId) => call(IPC.setFollows, id, prevId),
  chainRecordings: (sourceIdsInOrder) => call(IPC.chainRecordings, sourceIdsInOrder),
  separateRecordings: (sourceIds) => call(IPC.separateRecordings, sourceIds),
  addTranscriptLine: (id, transcriptLine) => call(IPC.addTranscriptLine, id, transcriptLine),
  updateTranscriptLine: (id, patch) => call(IPC.updateTranscriptLine, id, patch),
  deleteTranscriptLine: (id) => call(IPC.deleteTranscriptLine, id),
  splitTranscriptLine: (transcriptLineId, split) => call(IPC.splitTranscriptLine, transcriptLineId, split),
  markTranscriptLinesRead: (transcriptLineIds) => call(IPC.markTranscriptLinesRead, transcriptLineIds),
  addSourceNote: (id, note) => call(IPC.addSourceNote, id, note),
  updateSourceNote: (id, patch) => call(IPC.updateSourceNote, id, patch),
  deleteSourceNote: (id) => call(IPC.deleteSourceNote, id),
  getWaveformPeaks: (id, fromMediaMs, toMediaMs, buckets) =>
    call(IPC.getWaveformPeaks, id, fromMediaMs, toMediaMs, buckets),
  setDeviceOffset: (id, offsetMs, dateShiftDays) => call(IPC.setDeviceOffset, id, offsetMs, dateShiftDays),
  analyze: (id) => call(IPC.analyze, id),
  cancelAnalyze: (id) => call(IPC.cancelAnalyze, id),
  getAnalysisRun: () => call(IPC.getAnalysisRun),
  onAnalysisRun: (callback) => {
    const listener = (_event: unknown, run: AnalysisRun | null) => callback(run);
    ipcRenderer.on(IPC.analysisRun, listener);
    return () => ipcRenderer.removeListener(IPC.analysisRun, listener);
  },
  confirmAnchor: (id) => call(IPC.confirmAnchor, id),
  confirmAnchors: (sessionId, ids) => call(IPC.confirmAnchors, sessionId, ids),
  removeAnchor: (id) => call(IPC.removeAnchor, id),
  addTimeEvidence: (input) => call(IPC.addTimeEvidence, input),
  confirmPlacement: (id, startPlainDateTimeMs) => call(IPC.confirmPlacement, id, startPlainDateTimeMs),
  decidePlacement: (input) => call(IPC.decidePlacement, input),
  decideMany: (input) => call(IPC.decideMany, input),
  setEvidenceEnabled: (id, enabled) => call(IPC.setEvidenceEnabled, id, enabled),
  removeEvidence: (id) => call(IPC.removeEvidence, id),
  addAnchor: (input) => call(IPC.addAnchor, input),
  replaceAnchor: (id, input) => call(IPC.replaceAnchor, id, input),
  findAutomaticAlignment: (input) => call(IPC.findAutomaticAlignment, input),
  setVolumeSetting: (id, volumeSetting) => call(IPC.setVolumeSetting, id, volumeSetting),
  setScanPageNumbering: (sourceId, pages) => call(IPC.setScanPageNumbering, sourceId, pages),
  continueScanPageNumbering: (sourceId) => call(IPC.continueScanPageNumbering, sourceId),
  setScanPageHasNoDiaryEntry: (sourceId, scanPageIndex, hasNoDiaryEntry) =>
    call(IPC.setScanPageHasNoDiaryEntry, sourceId, scanPageIndex, hasNoDiaryEntry),
  setScanPageRotation: (sourceId, scanPageIndex, rotationDegrees) =>
    call(IPC.setScanPageRotation, sourceId, scanPageIndex, rotationDegrees),
  measureVolumeLevel: (id) => call(IPC.measureVolumeLevel, id),
  measureVolumeLevels: (id) => call(IPC.measureVolumeLevels, id),
  onVolumeLevelsMeasurement: (callback) => {
    const listener = (_event: unknown, measurement: VolumeLevelsMeasurement) => callback(measurement);
    ipcRenderer.on(IPC.volumeLevelsMeasurement, listener);
    return () => ipcRenderer.removeListener(IPC.volumeLevelsMeasurement, listener);
  },
  createDiaryEntry: (sourceId, frame) => call(IPC.createDiaryEntry, sourceId, frame),
  createDiaryEntryWithoutScan: (sessionId) => call(IPC.createDiaryEntryWithoutScan, sessionId),
  setDiaryEntryKind: (diaryEntryId, diaryEntryKind, marginNoteOfDiaryEntryId) =>
    call(IPC.setDiaryEntryKind, diaryEntryId, diaryEntryKind, marginNoteOfDiaryEntryId),
  confirmDiaryEntryEnd: (diaryEntryId, isEndConfirmed) => call(IPC.confirmDiaryEntryEnd, diaryEntryId, isEndConfirmed),
  addDiaryEntryFrame: (diaryEntryId, sourceId, frame) => call(IPC.addDiaryEntryFrame, diaryEntryId, sourceId, frame),
  removeDiaryEntryFrame: (diaryEntryId, index) => call(IPC.removeDiaryEntryFrame, diaryEntryId, index),
  moveDiaryEntryFrame: (diaryEntryId, index, frame) => call(IPC.moveDiaryEntryFrame, diaryEntryId, index, frame),
  setDiaryEntryFrameDiaryPageNumber: (diaryEntryId, index, diaryPageNumber) =>
    call(IPC.setDiaryEntryFrameDiaryPageNumber, diaryEntryId, index, diaryPageNumber),
  deleteDiaryEntry: (diaryEntryId) => call(IPC.deleteDiaryEntry, diaryEntryId),
  patchDiaryEntry: (diaryEntryId, patch) => call(IPC.patchDiaryEntry, diaryEntryId, patch),
  setDiaryEntryTranscribed: (diaryEntryId, isTranscribed) =>
    call(IPC.setDiaryEntryTranscribed, diaryEntryId, isTranscribed),
  setContext: (key, on) => call(IPC.setContext, key, on),
  setContextDetails: (key, details) => call(IPC.setContextDetails, key, details),
  moveContext: (key, contextPosition) => call(IPC.moveContext, key, contextPosition),
  sortContextByPage: (sessionId) => call(IPC.sortContextByPage, sessionId),
  setDiaryEntryRefs: (diaryEntryId, refs) => call(IPC.setDiaryEntryRefs, diaryEntryId, refs),
  createContextText: (sessionId, input) => call(IPC.createContextText, sessionId, input),
  undo: (id) => call(IPC.undo, id),
  moveEpisodeEdge: (id, edge, from, to) => call(IPC.moveEpisodeEdge, id, edge, from, to),
  addEpisodeAround: (id, at) => call(IPC.addEpisodeAround, id, at),
  resetEpisodes: (id) => call(IPC.resetEpisodes, id),
  getEnvelopes: (id) => call(IPC.getEnvelopes, id),
  readEnvelope: (sourceId) => call(IPC.readEnvelope, sourceId),
  redo: (id) => call(IPC.redo, id),
  getHistoryState: () => call(IPC.getHistoryState),
  changeLog: (opts) => call(IPC.changeLog, opts),
  exportChangeLog: () => call(IPC.exportChangeLog),
  getPathForFile: (file) => webUtils.getPathForFile(file),
  previewRecordingTranscriptImport: (sourceId, path) => call(IPC.previewRecordingTranscriptImport, sourceId, path),
  importRecordingTranscript: (sourceId, input) => call(IPC.importRecordingTranscript, sourceId, input),
  getProjectOverview: () => call(IPC.getProjectOverview),
  setProjectDataset: (dataset) => call(IPC.setProjectDataset, dataset),
  saveFieldCalendar: (days) => call(IPC.saveFieldCalendar, days),
  getSessionPreview: (id, montageMode) => call(IPC.getSessionPreview, id, montageMode),
  logImageRefJPEGFailure: (imageRefJPEGFailure) => call(IPC.logImageRefJPEGFailure, imageRefJPEGFailure),
  getProjectExportDefaults: () => call(IPC.getProjectExportDefaults),
  setProjectExportDefaults: (patch) => call(IPC.setProjectExportDefaults, patch),
  chooseExportFolder: () => call(IPC.chooseExportFolder),
  getMontageVideoBytesPerHour: () => call(IPC.getMontageVideoBytesPerHour),
  getSessionExportOverview: (sessionId) => call(IPC.getSessionExportOverview, sessionId),
  getExportStatus: (sessionId) => call(IPC.getExportStatus, sessionId),
  openExportFile: (sessionId, folder, exportFileKind) => call(IPC.openExportFile, sessionId, folder, exportFileKind),
  showSessionExportFolder: (sessionId, folder) => call(IPC.showSessionExportFolder, sessionId, folder),
  exportSession: (sessionId, request) => call(IPC.exportSession, sessionId, request),
  getSessionExportOutcome: (sessionId) => call(IPC.getSessionExportOutcome, sessionId),
  dismissSessionExportOutcome: (sessionId) => call(IPC.dismissSessionExportOutcome, sessionId),
  chooseOneTimeExportFolder: (sessionId) => call(IPC.chooseOneTimeExportFolder, sessionId),
  forgetOneTimeExportFolder: (sessionId) => call(IPC.forgetOneTimeExportFolder, sessionId),
  showPathToFix: (sessionId) => call(IPC.showPathToFix, sessionId),
  getExportRun: () => call(IPC.getExportRun),
  onExportRun: (callback) => {
    const listener = (_event: unknown, exportRun: ExportRun | null) => callback(exportRun);
    ipcRenderer.on(IPC.exportRun, listener);
    return () => ipcRenderer.removeListener(IPC.exportRun, listener);
  },
  cancelExportRun: () => call(IPC.cancelExportRun),
  getProjectExportOverview: () => call(IPC.getProjectExportOverview),
  exportProject: (request) => call(IPC.exportProject, request),
  getProjectExportOutcome: () => call(IPC.getProjectExportOutcome),
  dismissProjectExportOutcome: () => call(IPC.dismissProjectExportOutcome),
  openProjectReadme: () => call(IPC.openProjectReadme),
  showProjectExportFolder: () => call(IPC.showProjectExportFolder),
  // Request and reply belong together via `requestId`; the main process waits for the reply (`askRenderer` in
  // main/export/export-renderer-bridge.ts).
  onOverlayRequest: (render) => {
    const listener = (
      _event: unknown,
      requestId: number,
      overlayHeader: OverlayHeader,
      overlayFrames: OverlayFrame[],
      montageFormat: MontageFormat,
    ) => {
      render(overlayHeader, overlayFrames, montageFormat).then(
        (pngs) => ipcRenderer.send(IPC.overlayReply, requestId, pngs, null),
        (error: unknown) => ipcRenderer.send(IPC.overlayReply, requestId, [], String(error)),
      );
    };
    ipcRenderer.on(IPC.overlayRequest, listener);
    return () => ipcRenderer.removeListener(IPC.overlayRequest, listener);
  },
  onImageRefJPEGRequest: (render) => {
    const listener = (_event: unknown, requestId: number, imageRef: ImageRef, isPDF: boolean) => {
      render(imageRef, isPDF).then(
        (jpeg) => ipcRenderer.send(IPC.imageRefJPEGReply, requestId, jpeg),
        () => ipcRenderer.send(IPC.imageRefJPEGReply, requestId, null),
      );
    };
    ipcRenderer.on(IPC.imageRefJPEGRequest, listener);
    return () => ipcRenderer.removeListener(IPC.imageRefJPEGRequest, listener);
  },
  showInFolder: (path) => call(IPC.showInFolder, path),
  showProjectInFolder: () => call(IPC.showProjectInFolder),
  showSourceInFolder: (sourceId) => call(IPC.showSourceInFolder, sourceId),
  checkOriginals: (id, video) => call(IPC.checkOriginals, id, video),
  searchOriginals: (id) => call(IPC.searchOriginals, id),
  relinkOriginal: (id) => call(IPC.relinkOriginal, id),
  acceptOriginalVersion: (id) => call(IPC.acceptOriginalVersion, id),
  getProjectOriginals: () => call(IPC.getProjectOriginals),
  checkProjectOriginals: () => call(IPC.checkProjectOriginals),
  searchProjectOriginals: (folder) => call(IPC.searchProjectOriginals, folder),
  checkExportFolder: (suggestedFolder) => call(IPC.checkExportFolder, suggestedFolder),
  getExportFolderCheckRun: () => call(IPC.getExportFolderCheckRun),
  onExportFolderCheckRun: (callback) => {
    const listener = (_event: unknown, exportFolderCheckRun: ExportFolderCheckRun | null) =>
      callback(exportFolderCheckRun);
    ipcRenderer.on(IPC.exportFolderCheckRun, listener);
    return () => ipcRenderer.removeListener(IPC.exportFolderCheckRun, listener);
  },
  cancelExportFolderCheck: () => call(IPC.cancelExportFolderCheck),
  getFileCheckRun: () => call(IPC.getFileCheckRun),
  cancelFileCheckRun: () => call(IPC.cancelFileCheckRun),
  onFileCheckRun: (callback) => {
    const listener = (_event: unknown, run: FileCheckRun | null) => callback(run);
    ipcRenderer.on(IPC.fileCheckRun, listener);
    return () => ipcRenderer.removeListener(IPC.fileCheckRun, listener);
  },
};

contextBridge.exposeInMainWorld("feldspur", api);

/**
 * A call to the main process, typed by its channel against the method of `FeldspurApi` that sends on it (as the handler
 * in `apps/desktop/src/main/ipc/` is). The reply comes in an envelope (`IpcReply`); an error in it is thrown here. Only
 * the text of an error survives `contextBridge`, so it travels packed inside it (`encodeWire`) and becomes a
 * `FeldspurError` again in `apps/desktop/src/renderer/platform/bridge.ts`.
 */
async function call<C extends CallChannel>(channel: C, ...args: CallArgs<C>): Promise<CallReply<C>> {
  // What arrives over IPC is untyped; the handler replied with the same `CallReply<C>` (`handle` in
  // main/ipc/handle.ts).
  const reply = (await ipcRenderer.invoke(channel, ...args)) as IpcReply<CallReply<C>>;
  if (reply.ok) return reply.value;
  throw new Error(encodeWire(reply.error));
}
