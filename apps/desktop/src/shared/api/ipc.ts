/**
 * Channel names of the calls between UI and main process.
 *
 * Part of the interface between UI and main process; overview in `apps/desktop/src/shared/api.ts`. Everything here must
 * be transferable via IPC (JSON-like data only).
 */
import type { WireError } from "@feldspur/core/errors";

/**
 * Envelope of every reply to a call: the value or the error (`packages/core/src/errors.ts`). The main process packs it
 * (`apps/desktop/src/main/ipc/handle.ts`), the bridge unpacks it (`apps/desktop/src/preload/preload.ts`); the UI never
 * sees the envelope.
 */
export type IpcReply<R> = { ok: true; value: R } | { ok: false; error: WireError };

/**
 * Channel names of the IPC calls; a call from `FeldspurApi` uses the channel with the same key. The bridge
 * (`apps/desktop/src/preload/preload.ts`) sends on the channel, the main process answers. The part before the colon
 * says where the handler is (files under `apps/desktop/src/main/ipc/`) and which step it belongs to:
 *
 * - `project.ts` (project, overview, history, dialogs): `project:`, `backup:`, `citation:`, `clipboard:`, `history:`
 * - `sessions.ts` (session, collecting, arranging sources): `session:`, `import:`, `source:`, plus `device:rename`,
 *   `device:merge`, `device:remove` and `device:set-person`
 * - `sync.ts` (syncing): the remaining `device:`, `audio:`, `anchor:`, `evidence:`, `level:` and `progress`
 * - `review.ts` (reviewing, transcribing, diary, context): `episodes:`, `transcript:`, `waveform:`, `note:`, `diary:`,
 *   `context:`
 * - `export.ts` (exporting, originals of a session): `export:`, `originals:`, `shell:`
 * - `originals.ts` (originals of the whole project, taking a new version): `originals:project`,
 *   `originals:check-project`, `originals:search-project`, `originals:accept-version`
 *
 * Channels ending in `…:progress` and `progress` are messages from the main process to the UI, not calls. `overlay:`
 * and `still:` are request and reply when drawing for the montage video (`registerOverlayBridge`,
 * `apps/desktop/src/main/export.ts`). The order of the entries has no meaning.
 */
export const IPC = {
  newProject: "project:new",
  openProject: "project:open",
  recentProjects: "project:recent",
  openRecent: "project:open-recent",
  forgetRecent: "project:forget-recent",
  researchers: "researchers:list",
  addResearcher: "researchers:add",
  updateResearcher: "researchers:update",
  removeResearcher: "researchers:remove",
  backups: "backup:list",
  createBackup: "backup:create",
  openBackupCopy: "backup:open-copy",
  showBackupFolder: "backup:show-folder",
  citationInfo: "citation:info",
  lookupCitationDoi: "citation:lookup",
  cancelCitationLookup: "citation:cancel",
  copyText: "clipboard:write",
  copyTable: "clipboard:write-table",
  openCitationLink: "citation:open-link",
  setMenu: "menu:set",
  menuCommand: "menu:command",
  editText: "menu:edit-text",
  currentProject: "project:current",
  createSession: "session:create",
  getSession: "session:get",
  pickFiles: "import:pick",
  importPaths: "import:paths",
  cancelImport: "import:cancel",
  importProgress: "import:progress",
  setReference: "device:set-reference",
  setDeviceUtc: "device:set-utc",
  setDeviceTimeZone: "device:set-timezone",
  rereadDevice: "device:reread",
  clearDeviceChecks: "device:clear-checks",
  renameDevice: "device:rename",
  updateSession: "session:update",
  deleteSession: "session:delete",
  removeSource: "source:remove",
  moveSource: "source:move",
  mergeDevices: "device:merge",
  removeDevice: "device:remove",
  setDevicePerson: "device:set-person",
  setPartOf: "source:part-of",
  setSourceKind: "source:kind",
  setFollows: "source:follows",
  addTranscriptLine: "transcript:add",
  importTranscript: "transcript:import",
  updateTranscriptLine: "transcript:update",
  deleteTranscriptLine: "transcript:delete",
  waveformPeaks: "waveform:peaks",
  addSourceNote: "note:add",
  updateSourceNote: "note:update",
  deleteSourceNote: "note:delete",
  setDeviceOffset: "device:set-offset",
  setDiaryNote: "diary:set-note",
  analyze: "audio:analyze",
  cancelAnalyze: "audio:analyze-cancel",
  confirmAnchor: "anchor:confirm",
  confirmAnchors: "anchor:confirm-many",
  rejectAnchor: "anchor:reject",
  addTime: "evidence:add",
  confirmPlacement: "evidence:confirm",
  decidePlacement: "evidence:decide",
  decideMany: "evidence:decide-many",
  setEvidenceEnabled: "evidence:enable",
  removeEvidence: "evidence:remove",
  addAnchor: "anchor:add",
  replaceAnchor: "anchor:replace",
  alignRefine: "anchor:refine",
  setLevel: "level:set",
  measureLevel: "level:measure",
  setPageNumbering: "diary:page-numbering",
  createDiaryEntry: "diary:create",
  addDiaryRegion: "diary:add-region",
  removeDiaryRegion: "diary:remove-region",
  moveDiaryRegion: "diary:move-region",
  setDiaryRegionPage: "diary:region-page",
  deleteDiaryEntry: "diary:delete",
  patchDiaryEntry: "diary:patch",
  setContext: "context:set",
  setContextDetails: "context:details",
  moveContext: "context:move",
  sortContextByPage: "context:sort",
  setEntryRefs: "context:refs",
  createContextText: "context:text",
  progress: "progress",
  undo: "history:undo",
  moveEpisodeEdge: "episodes:move-edge",
  addEpisodeAround: "episodes:add-around",
  resetEpisodes: "episodes:reset",
  envelopes: "episodes:envelopes",
  redo: "history:redo",
  historyState: "history:state",
  changeLog: "history:change-log",
  exportChangeLog: "history:export-change-log",
  previewExport: "export:preview",
  exportStatus: "export:status",
  exportCard: "export:card",
  openExportFile: "export:open-file",
  projectOverview: "project:overview",
  setProjectDataset: "project:set-dataset",
  saveFieldCalendar: "project:save-field-calendar",
  watchPreview: "export:watch",
  setMontageFormat: "export:set-format",
  exportSession: "export:run",
  cancelExport: "export:cancel",
  exportProgress: "export:progress",
  exportProject: "export:project",
  cancelProjectExport: "export:project-cancel",
  projectExportProgress: "export:project-progress",
  openProjectReadme: "export:project-open-readme",
  overlayRequest: "overlay:request",
  overlayReply: "overlay:reply",
  stillRequest: "still:request",
  stillReply: "still:reply",
  showInFolder: "shell:show-in-folder",
  checkOriginals: "originals:check",
  searchOriginals: "originals:search",
  relinkOriginal: "originals:relink",
  acceptOriginalVersion: "originals:accept-version",
  projectOriginals: "originals:project",
  checkProjectOriginals: "originals:check-project",
  searchProjectOriginals: "originals:search-project",
  originalsProgress: "originals:progress",
  checkFolder: "export:check-folder",
  cancelFolderCheck: "export:cancel-check-folder",
  folderCheckProgress: "export:check-folder-progress",
} as const;
