/**
 * Kanalnamen der Aufrufe zwischen Oberfläche und Hauptprozess.
 *
 * Teil der Schnittstelle zwischen Oberfläche und Hauptprozess; Übersicht in `apps/desktop/src/shared/api.ts`. Alles
 * hier muss sich per IPC übertragen lassen (nur JSON-artige Daten).
 */
import type { WireError } from "@feldspur/core/errors";

/**
 * Umschlag jeder Antwort auf einen Aufruf: der Wert oder der Fehler (`packages/core/src/errors.ts`). Der
 * Hauptprozess packt ein (`apps/desktop/src/main/ipc/handle.ts`), die Brücke packt aus
 * (`apps/desktop/src/preload/preload.ts`); die Oberfläche sieht den Umschlag nie.
 */
export type IpcReply<R> = { ok: true; value: R } | { ok: false; error: WireError };

/**
 * Kanalnamen der IPC-Aufrufe; ein Aufruf aus `FeldspurApi` nutzt den Kanal mit demselben Schlüssel. Die Brücke
 * (`apps/desktop/src/preload/preload.ts`) schickt auf dem Kanal, der Hauptprozess antwortet. Der Teil vor dem
 * Doppelpunkt sagt, wo der Handler steht (Dateien unter `apps/desktop/src/main/ipc/`) und zu welchem Schritt er gehört:
 *
 * - `project.ts` (Projekt, Übersicht, Verlauf, Dialoge): `project:`, `backup:`, `citation:`, `clipboard:`, `history:`
 * - `sessions.ts` (Einsatz, Einsammeln, Quellen ordnen): `session:`, `import:`, `source:`, dazu `device:rename` und
 *   `device:merge`
 * - `sync.ts` (Abgleichen): die übrigen `device:`, `audio:`, `anchor:`, `evidence:`, `level:` und `progress`
 * - `review.ts` (Durchsehen, Mitschreiben, Tagebuch, Kontext): `episodes:`, `transcript:`, `waveform:`, `note:`,
 *   `diary:`, `context:`
 * - `export.ts` (Ausgeben, Originale): `export:`, `originals:`, `shell:`
 *
 * Kanäle auf `…:progress` und `progress` sind Meldungen vom Hauptprozess an die Oberfläche, keine Aufrufe.
 * `overlay:` und `still:` sind Anfrage und Antwort beim Zeichnen für das Montagevideo (`registerOverlayBridge`,
 * `apps/desktop/src/main/export.ts`). Die Reihenfolge der Einträge hat keine Bedeutung.
 */
export const IPC = {
  newProject: "project:new",
  openProject: "project:open",
  recentProjects: "project:recent",
  openRecent: "project:open-recent",
  forgetRecent: "project:forget-recent",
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
  originalsProgress: "originals:progress",
  checkFolder: "export:check-folder",
  cancelFolderCheck: "export:cancel-check-folder",
  folderCheckProgress: "export:check-folder-progress",
} as const;
