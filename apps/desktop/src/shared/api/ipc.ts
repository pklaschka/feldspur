/**
 * Channel names of the calls between UI and main process, and the types of their arguments and replies by channel
 * (`CallArgs`, `CallReply`), which bridge and handlers share.
 *
 * Part of the interface between UI and main process; overview in `apps/desktop/src/shared/api/index.ts`. Everything here must
 * be transferable via IPC (JSON-like data only).
 */
import type { WireError } from "@feldspur/core/errors";
import type { FeldspurApi } from "./bridge.ts";

/**
 * Envelope of every reply to a call: the value or the error (`packages/core/src/errors.ts`). The main process packs it
 * (`apps/desktop/src/main/ipc/handle.ts`), the bridge unpacks it (`apps/desktop/src/preload/preload.ts`); the UI never
 * sees the envelope.
 */
export type IpcReply<R> = { ok: true; value: R } | { ok: false; error: WireError };

/** The arguments the UI passes on channel `C`. */
export type CallArgs<C extends CallChannel> = Parameters<CallMethod<C>>;

/** What the UI receives on channel `C`: the value its promise holds. */
export type CallReply<C extends CallChannel> = Awaited<ReturnType<CallMethod<C>>>;

/** The method of `FeldspurApi` the bridge sends on channel `C`. */
type CallMethod<C extends CallChannel> = Extract<FeldspurApi[CallKeyOf<C>], (...args: never[]) => unknown>;

/**
 * Channel names of the IPC calls; a call from `FeldspurApi` uses the channel with the same key. The bridge
 * (`apps/desktop/src/preload/preload.ts`) sends on the channel, the main process answers. The part before the colon
 * says where the handler is (files under `apps/desktop/src/main/ipc/`) and which step it belongs to:
 *
 * - `project.ts` (project, overview, history, dialogs, menu, window): `project:`, `app:`, `citation:`, `clipboard:`,
 *   `history:`, `menu:`, `shell:`
 * - `researchers.ts` (researchers of the project and who was present at a session): `researchers:`
 * - `backups.ts` (listing and writing backups, opening one as a copy): `backup:`
 * - `sessions.ts` (session, collecting, arranging sources): `session:`, `import:`, `source:`, plus `device:rename`,
 *   `device:merge`, `device:remove` and `device:set-person`
 * - `sync.ts` (syncing): `audio:`, `anchor:`, `evidence:`, `volume-setting:`, `volume-level:`
 * - `device-clock.ts` (syncing, device clocks): the remaining `device:`
 * - `review.ts` (reviewing, diary, context, notes): `episodes:`, `waveform:`, `note:`, `diary:`, `context:`
 * - `recording-transcript.ts` (transcript lines and their import): `recording-transcript:`
 * - `export.ts` (exporting, the defaults for it, checking an export folder): `export:`, `export-run:`,
 *   `export-folder-check:`
 * - `originals.ts` (originals of a session and of the whole project, taking a new version): `originals:`,
 *   `file-check:`
 *
 * Channels ending in `…:progress`, `…:state` and `…-state` are messages from the main process to the UI, not calls.
 * `overlay:` and `image-ref-jpeg:` are request and reply when drawing for the montage video (`registerOverlayBridge`,
 * `apps/desktop/src/main/export/export-renderer-bridge.ts`), `window:` likewise when the window closes
 * (`apps/desktop/src/main/window/window-closing.ts`). The order of the entries has no meaning.
 */
export const IPC = {
  newProject: "project:new",
  openProject: "project:open",
  getRecentProjects: "project:recent",
  openRecent: "project:open-recent",
  forgetRecent: "project:forget-recent",
  rememberPlace: "project:remember-place",
  takePendingExternalOpenError: "project:take-open-error",
  getResearchers: "researchers:list",
  addResearcher: "researchers:add",
  updateResearcher: "researchers:update",
  removeResearcher: "researchers:remove",
  setResearcherPresent: "researchers:set-present",
  getBackups: "backup:list",
  createBackup: "backup:create",
  chooseBackupCopyPath: "backup:choose-copy-path",
  openBackupCopy: "backup:open-copy",
  showBackupFolder: "backup:show-folder",
  getCitationInfo: "citation:info",
  lookupCitationDoi: "citation:lookup",
  cancelCitationLookup: "citation:cancel",
  copyText: "clipboard:write",
  copyTable: "clipboard:write-table",
  openCitationLink: "citation:open-link",
  setMenu: "menu:set",
  setNativeTexts: "menu:set-native-texts",
  rememberUILocale: "app:remember-ui-locale",
  setWindowBackgroundColor: "app:set-window-background-color",
  menuCommand: "menu:command",
  externalOpenFailed: "project:open-failed",
  windowClosing: "window:closing",
  windowSaved: "window:saved",
  editText: "menu:edit-text",
  getCurrentProject: "project:current",
  createSession: "session:create",
  getSession: "session:get",
  pickFiles: "import:pick",
  importPaths: "import:paths",
  cancelImport: "import:cancel",
  getCollecting: "import:running",
  collecting: "import:state",
  setAsReferenceClock: "device:set-reference",
  setDeviceUTC: "device:set-utc",
  setDeviceTimeZone: "device:set-timezone",
  setDeviceDateShift: "device:set-date-shift",
  setDeviceStampMeaning: "device:set-stamp-meaning",
  rereadDevice: "device:reread",
  clearDeviceChecks: "device:clear-checks",
  renameDevice: "device:rename",
  updateSession: "session:update",
  deleteSession: "session:delete",
  removeSource: "source:remove",
  moveSource: "source:move",
  removeSources: "sources:remove",
  moveSources: "sources:move",
  moveSourcesToSession: "sources:to-session",
  setSourcesKind: "sources:kind",
  mergeDevices: "device:merge",
  removeDevice: "device:remove",
  setDevicePerson: "device:set-person",
  setMainImage: "source:main-image",
  stackPhotos: "source:stack-photos",
  setPhotoStackMainImage: "source:photo-stack-main-image",
  setSourceKind: "source:kind",
  setImageDescription: "source:image-description",
  setFollows: "source:follows",
  chainRecordings: "sources:chain",
  separateRecordings: "sources:separate",
  addTranscriptLine: "recording-transcript:add",
  previewRecordingTranscriptImport: "recording-transcript:preview-import",
  importRecordingTranscript: "recording-transcript:import",
  updateTranscriptLine: "recording-transcript:update",
  deleteTranscriptLine: "recording-transcript:delete",
  splitTranscriptLine: "recording-transcript:split",
  markTranscriptLinesRead: "recording-transcript:mark-read",
  getWaveformPeaks: "waveform:peaks",
  addSourceNote: "note:add",
  updateSourceNote: "note:update",
  deleteSourceNote: "note:delete",
  setDeviceOffset: "device:set-offset",
  analyze: "audio:analyze",
  cancelAnalyze: "audio:analyze-cancel",
  getAnalysisRun: "audio:analyze-running",
  analysisRun: "audio:analyze-state",
  confirmAnchor: "anchor:confirm",
  confirmAnchors: "anchor:confirm-many",
  removeAnchor: "anchor:remove",
  addTimeEvidence: "evidence:add",
  confirmPlacement: "evidence:confirm",
  decidePlacement: "evidence:decide",
  decideMany: "evidence:decide-many",
  setEvidenceEnabled: "evidence:enable",
  removeEvidence: "evidence:remove",
  addAnchor: "anchor:add",
  replaceAnchor: "anchor:replace",
  findAutomaticAlignment: "anchor:find-automatic-alignment",
  setVolumeSetting: "volume-setting:set",
  measureVolumeLevel: "volume-level:measure",
  measureVolumeLevels: "volume-level:measure-all",
  volumeLevelsMeasurement: "volume-level:measure-all-state",
  setScanPageNumbering: "diary:scan-page-numbering",
  continueScanPageNumbering: "diary:continue-scan-page-numbering",
  setScanPageHasNoDiaryEntry: "diary:scan-page-has-no-entry",
  setScanPageRotation: "diary:scan-page-rotation",
  createDiaryEntry: "diary:create",
  createDiaryEntryWithoutScan: "diary:create-without-scan",
  setDiaryEntryKind: "diary:kind",
  confirmDiaryEntryEnd: "diary:confirm-end",
  addDiaryEntryFrame: "diary:add-frame",
  removeDiaryEntryFrame: "diary:remove-frame",
  moveDiaryEntryFrame: "diary:move-frame",
  setDiaryEntryFrameDiaryPageNumber: "diary:frame-diary-page-number",
  deleteDiaryEntry: "diary:delete",
  patchDiaryEntry: "diary:patch",
  setDiaryEntryTranscribed: "diary:set-transcribed",
  setContext: "context:set",
  setContextDetails: "context:details",
  moveContext: "context:move",
  sortContextByPage: "context:sort",
  setDiaryEntryRefs: "context:refs",
  createContextText: "context:text",
  undo: "history:undo",
  moveEpisodeEdge: "episodes:move-edge",
  addEpisodeAround: "episodes:add-around",
  resetEpisodes: "episodes:reset",
  getEnvelopes: "episodes:envelopes",
  readEnvelope: "episodes:read-envelope",
  redo: "history:redo",
  getHistoryState: "history:state",
  changeLog: "history:change-log",
  exportChangeLog: "history:export-change-log",
  getProjectOverview: "project:overview",
  setProjectDataset: "project:set-dataset",
  saveFieldCalendar: "project:save-field-calendar",
  getSessionPreview: "export:session-preview",
  logImageRefJPEGFailure: "export:log-image-ref-jpeg-failure",
  getProjectExportDefaults: "export:defaults",
  setProjectExportDefaults: "export:set-defaults",
  chooseExportFolder: "export:choose-export-folder",
  getMontageVideoBytesPerHour: "export:montage-video-bytes-per-hour",
  getSessionExportOverview: "export:session-overview",
  getExportStatus: "export:status",
  openExportFile: "export:open-file",
  showSessionExportFolder: "export:show-session-export-folder",
  exportSession: "export:run",
  getSessionExportOutcome: "export:session-outcome",
  dismissSessionExportOutcome: "export:dismiss-session-outcome",
  chooseOneTimeExportFolder: "export:choose-one-time-folder",
  forgetOneTimeExportFolder: "export:forget-one-time-folder",
  showPathToFix: "export:show-path-to-fix",
  getExportRun: "export-run:running",
  exportRun: "export-run:state",
  cancelExportRun: "export-run:cancel",
  getProjectExportOverview: "export:project-overview",
  exportProject: "export:project",
  getProjectExportOutcome: "export:project-outcome",
  dismissProjectExportOutcome: "export:dismiss-project-outcome",
  openProjectReadme: "export:project-open-readme",
  showProjectExportFolder: "export:project-show-folder",
  overlayRequest: "overlay:request",
  overlayReply: "overlay:reply",
  imageRefJPEGRequest: "image-ref-jpeg:request",
  imageRefJPEGReply: "image-ref-jpeg:reply",
  showInFolder: "shell:show-in-folder",
  showProjectInFolder: "shell:show-project-in-folder",
  showSourceInFolder: "shell:show-source-in-folder",
  checkOriginals: "originals:check",
  searchOriginals: "originals:search",
  relinkOriginal: "originals:relink",
  acceptOriginalVersion: "originals:accept-version",
  getProjectOriginals: "originals:project",
  checkProjectOriginals: "originals:check-project",
  searchProjectOriginals: "originals:search-project",
  getFileCheckRun: "file-check:running",
  fileCheckRun: "file-check:state",
  cancelFileCheckRun: "originals:cancel",
  checkExportFolder: "export-folder-check:start",
  getExportFolderCheckRun: "export-folder-check:running",
  exportFolderCheckRun: "export-folder-check:state",
  cancelExportFolderCheck: "export-folder-check:cancel",
} as const;

/**
 * A key of `IPC` whose channel the UI calls: the name of a method of `FeldspurApi` (channels for messages from the main
 * process, such as `…:progress`, have no method and cannot be called).
 */
type CallKey = keyof typeof IPC & keyof FeldspurApi;

/**
 * The channel of a call: `IPC[key]`. The bridge sends on it (`call` in `apps/desktop/src/preload/preload.ts`), the main
 * process answers it (`handle` in `apps/desktop/src/main/ipc/handle.ts`); both are typed by it against the same method
 * of `FeldspurApi`, so a field renamed in `shared/api/` fails the type check on both sides.
 */
export type CallChannel = (typeof IPC)[CallKey];

/** The key in `IPC` (and so the method of `FeldspurApi`) whose channel is `C`. */
type CallKeyOf<C extends CallChannel> = { [K in CallKey]: (typeof IPC)[K] extends C ? K : never }[CallKey];
