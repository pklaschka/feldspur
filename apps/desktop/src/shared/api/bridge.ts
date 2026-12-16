/**
 * `FeldspurApi`: all calls available to the UI as `window.feldspur` (`apps/desktop/src/preload/preload.ts`), split by
 * UI area. A UI module can thus state which part it needs (`MaterialApi`) instead of requiring the whole interface.
 *
 * Part of the interface between UI and main process; overview in `apps/desktop/src/shared/api.ts`. Everything here must
 * be transferable via IPC (JSON-like data only).
 */
import type { WireError } from "@feldspur/core/errors";
import type { NativeTexts } from "../native-texts.ts";
import type { DatasetInfo, Peaks, StampMeaning, VolumeSetting } from "@feldspur/core";
import type { CalendarDay, ExportStatus, FolderCheck, MontageFormat } from "@feldspur/media";
import type {
  AlignRefineInput,
  AlignResult,
  AnchorInput,
  DecideInput,
  DecideManyInput,
  FolderCheckProgress,
  AnalysisRun,
  Collecting,
  OriginalsCheck,
  FileCheckRun,
  ImageKind,
  OriginalsSearch,
  PickKind,
  ProjectOriginals,
  TimeEvidenceInput,
} from "./material.ts";
import type {
  ExportProgress,
  ExportRequest,
  ExportRequestOptions,
  ExportRunResult,
  ProjectExportProgress,
  ProjectExportRequest,
  ProjectExportResult,
  SessionTranscriptPreview,
  WatchPreview,
} from "./output.ts";
import type {
  BackupCopyRequest,
  PlaceInProject,
  BackupOverview,
  AppMenu,
  TextEdit,
  CitationInfo,
  CitationLookup,
  ExportCard,
  NewSessionInput,
  ProjectInfo,
  ProjectOverview,
  RecentProject,
  ResearcherInput,
  ResearcherView,
  SessionDeletion,
  SessionPatch,
} from "./project.ts";
import type {
  ChangeLogRequest,
  ChangeLogStep,
  HistoryResult,
  ImportResult,
  SessionMoved,
  SessionView,
} from "./session.ts";
import type {
  ContextDetails,
  DiaryPatch,
  PageNumberingInput,
  Region,
  SourceNoteInput,
  TranscriptImportMode,
  TranscriptPatch,
} from "./transcription.ts";
import type { EpisodeEdge } from "./timeline.ts";

/** Project: open, create, back up, cite, create and change sessions, overview. */
export interface ProjectApi {
  /** Save dialog for a new project; null on cancel. */
  newProject(): Promise<ProjectInfo | null>;
  /** Open dialog; null on cancel. */
  openProject(): Promise<ProjectInfo | null>;
  /** Recently opened projects, newest first. */
  recentProjects(): Promise<RecentProject[]>;
  openRecent(path: string): Promise<ProjectInfo | null>;
  /** Remove an entry from “Zuletzt geöffnet” (recent; the file stays); returns the new list. */
  forgetRecent(path: string): Promise<RecentProject[]>;
  /**
   * Keeps the place just opened in the open project as where work stopped there (“zuletzt: …” on the start page, and
   * where the project opens next time). Returns the recent list with it.
   *
   * @param projectPath The project the place is in (`ProjectInfo.path`): a report that arrives after a switch of
   *   project names the previous one and is ignored, instead of setting the new project's place.
   */
  rememberPlace(projectPath: string, place: PlaceInProject): Promise<RecentProject[]>;
  /**
   * The error on opening a project from outside the UI (double click, “Open with”, the Dock) that the UI has not shown
   * yet, or null. Taking it clears it.
   */
  takeOpenErrorFromOutside(): Promise<WireError | null>;
  /** The researchers of the project with the devices they carried, in the order they were added. */
  researchers(): Promise<ResearcherView[]>;
  /** Adds a researcher; an undo step. Reply: all researchers. */
  addResearcher(input: ResearcherInput): Promise<ResearcherView[]>;
  /** Changes what is entered for a researcher; an undo step. Reply: all researchers. */
  updateResearcher(id: string, input: ResearcherInput): Promise<ResearcherView[]>;
  /** Removes a researcher; their devices stay and belong to nobody. An undo step. Reply: all researchers. */
  removeResearcher(id: string): Promise<ResearcherView[]>;
  /**
   * Notes that a researcher was present at a session (= „Dabei waren“ in the session's details), or takes that back.
   * An undo step. Reply: all researchers.
   */
  setResearcherPresent(researcherId: string, sessionId: string, present: boolean): Promise<ResearcherView[]>;
  /** Backups of the open project; null without a project. */
  backups(): Promise<BackupOverview | null>;
  /**
   * “Jetzt sichern” (back up now): writes a backup by hand into the backup folder, next to the automatic ones. Returns
   * the path of the written file.
   */
  createBackup(): Promise<string>;
  /**
   * “Speicherort ändern…” (change location) for the copy of a backup: the system's save dialog, starting at the
   * suggested path. Returns the chosen path, null on cancel.
   */
  chooseBackupCopyPath(suggestedPath: string): Promise<string | null>;
  /**
   * Open a backup as a new, independent project: check the file, copy it to `copyPath`, open the copy instead of the
   * open project. Without a request, the backup and the place of the copy are asked with the system's dialogs (null if
   * either is cancelled). A file already at `copyPath` is never overwritten, nor is the backup.
   */
  openBackupCopy(request?: BackupCopyRequest): Promise<ProjectInfo | null>;
  /** Show the backup folder in the file manager. */
  showBackupFolder(): Promise<void>;
  /**
   * Version, release date and remembered DOI of the version for “Feldspur zitieren” (cite Feldspur). Queries nothing on
   * the network.
   */
  citationInfo(): Promise<CitationInfo>;
  /** Look up the DOI of the running version on Zenodo (only on button press). */
  lookupCitationDoi(): Promise<CitationLookup>;
  cancelCitationLookup(): Promise<void>;
  /** Text to the clipboard. */
  copyText(text: string): Promise<void>;
  /** Table to the clipboard: as HTML (for Word and the like) and as text for everything else. */
  copyTable(html: string, text: string): Promise<void>;
  /** Open an address at doi.org or zenodo.org in the browser. */
  openCitationLink(url: string): Promise<void>;
  /**
   * Sets the application menu (the menu bar of the window, on the Mac of the screen). The UI builds it from its
   * commands in its language and sends it again whenever a command starts or stops applying.
   */
  setMenu(menus: AppMenu[]): Promise<void>;
  /** The texts of the operating system's own windows (file dialogs and more) in the UI's language. */
  setNativeTexts(texts: NativeTexts): Promise<void>;
  /**
   * The language the UI shows (“de”, “en”), kept for the next start: Chromium writes dates in native date fields in the
   * language it starts with (`main/ui-locale.ts`).
   */
  rememberUiLocale(locale: string): Promise<void>;
  /** A command was chosen in the application menu; `id` as sent with `setMenu`. Returns the unsubscribe function. */
  onMenuCommand(callback: (id: string) => void): () => void;
  /** Says that opening a project from outside the UI failed; the error itself comes from `takeOpenErrorFromOutside`. */
  onOpenFailedFromOutside(callback: () => void): () => void;
  /** Takes back or restores typing in the focused text field, as the field's own undo does. */
  editText(action: TextEdit): Promise<void>;
  /** The currently open project, null without one; this is how the UI finds its state on load. */
  currentProject(): Promise<ProjectInfo | null>;
  createSession(input: NewSessionInput): Promise<ProjectInfo>;
  updateSession(sessionId: string, patch: SessionPatch): Promise<{ sessionView: SessionView; project: ProjectInfo }>;
  /** Remove a session including sources, evidence, diary and transcript from the project (original files stay). */
  deleteSession(sessionId: string): Promise<SessionDeletion>;
  /**
   * Key figures of all sessions for the overview: what went in, what the export yields and whether it already exists
   * like that. Describes the state in the project.
   */
  projectOverview(): Promise<ProjectOverview>;
  /**
   * Save dataset details for the whole project (issue #206); an undo step. Empty fields are dropped. Reply: the saved
   * details.
   */
  setProjectDataset(dataset: DatasetInfo): Promise<DatasetInfo>;
  /** Save the field calendar of the chosen days as an SVG graphic (dialog); path or null on cancel. */
  saveFieldCalendar(days: CalendarDay[]): Promise<string | null>;
  /** Show a file in the file manager. */
  showInFolder(path: string): Promise<void>;
  /** Path of a file dropped via drag & drop. No IPC: the bridge answers this itself (`webUtils`). */
  pathForFile(file: File): string;
}

/** The session as a whole: fetch its view, undo and redo, change log. */
export interface SessionApi {
  /** Load a session's view without changing anything. */
  getSession(sessionId: string): Promise<SessionView>;
  /**
   * Undo or redo the last step. Returns the step's label (null if there was none), the project and the session's view,
   * if the session still exists afterwards.
   */
  undo(sessionId: string | null): Promise<HistoryResult>;
  /** Like `undo`, for redo. */
  redo(sessionId: string | null): Promise<HistoryResult>;
  /** Labels of the steps undo and redo would hit next; null = none. */
  historyState(): Promise<{ undo: string | null; redo: string | null; serial: number }>;
  /**
   * Permanent change log of the project, newest steps first, each with the sessions it concerns; `before` pages
   * further back, `sessionId` and `query` narrow it.
   */
  changeLog(request: ChangeLogRequest): Promise<ChangeLogStep[]>;
  /** Save the whole change log as CSV (save dialog). Returns the path, null on cancel. */
  exportChangeLog(): Promise<string | null>;
}

/** Room “Material”: collecting, devices, arranging sources, time evidence and sync, checking originals. */
export interface MaterialApi {
  /**
   * The system's dialog for choosing what to collect; empty on cancel. Files and folders are asked for separately:
   * on Windows and Linux one dialog cannot offer both.
   */
  pickFiles(what: PickKind): Promise<string[]>;
  /**
   * Collecting: read files and folders (checksum, metadata) and add them as sources to the session. The originals stay
   * where they are. Not an undo step.
   */
  importPaths(sessionId: string, paths: string[]): Promise<ImportResult>;
  /** Cancel the collecting run; nothing is taken over. */
  cancelImport(sessionId: string): Promise<void>;
  /** The collecting run right now; `null` while none runs. */
  getCollecting(): Promise<Collecting | null>;
  /**
   * Hears the collecting run in full every time it changes: started, progress, “Abbrechen” asked for, and `null`
   * once it is over (taken over, cancelled or failed).
   *
   * @returns Stops listening.
   */
  onCollecting(callback: (collecting: Collecting | null) => void): () => void;
  /** Make this device the session's reference clock. */
  setReference(deviceId: string): Promise<SessionView>;
  renameDevice(deviceId: string, label: string): Promise<SessionView>;
  /** Convert the device's timestamps marked as UTC (true) or read them as local time (false). */
  setDeviceUtc(deviceId: string, utc: boolean): Promise<SessionView>;
  /** Time zone of the device clock (IANA); null = as the session. */
  setDeviceTimeZone(deviceId: string, timeZone: string | null): Promise<SessionView>;
  /** The device clock stood on a wrong day: add `days` (real day minus shown day) to all it shows; 0 = none. */
  setDeviceDateShift(deviceId: string, days: number): Promise<SessionView>;
  /**
   * Settle whether the creation time of the device's recordings means their start or their end (“auto”: decided
   * when collecting). Rebuilds their time evidence from the stored metadata and holds for later collections.
   */
  setDeviceStampMeaning(deviceId: string, stampMeaning: StampMeaning): Promise<SessionView>;
  /**
   * Re-read the time evidence of all of the device's sources from the original files (metadata, file name, camera
   * timecode). Anchors, manual entries and decisions stay. `changed` = sources with changed evidence, `missing` = short
   * labels of the sources whose original could not be found.
   */
  rereadDevice(deviceId: string): Promise<{ sessionView: SessionView; changed: number; missing: string[] }>;
  /** Remove all confirmations (“geprüft”, checked, including decisions on conflicts) from the device's sources. */
  clearDeviceChecks(deviceId: string): Promise<SessionView>;
  /** Remove a source from the project (the original file stays). */
  removeSource(sourceId: string): Promise<SessionView>;
  /** Move a source to another device; { newLabel } creates a new device. */
  moveSource(sourceId: string, target: string | { newLabel: string }): Promise<SessionView>;
  /** Take several files out of the session at once (one undo step with a message); the originals stay. */
  removeSources(sourceIds: string[]): Promise<SessionView>;
  /** Put several files under another device at once (one undo step); { newLabel } creates one device for all. */
  moveSources(sourceIds: string[], target: string | { newLabel: string }): Promise<SessionView>;
  /**
   * Move files into another session, or into a new one made for them (`{ newTitle }`; it gets the day of the
   * earliest file). One undo step with a message. Anchors and follow-up links to files that stay are cut.
   */
  moveSourcesToSession(sourceIds: string[], target: string | { newTitle: string }): Promise<SessionMoved>;
  /** Treat several images as diary pages or as photos at once (one undo step). */
  setSourcesKind(sourceIds: string[], kind: ImageKind): Promise<SessionView>;
  /** Put all sources of `fromDeviceId` under `intoDeviceId`; its clock offset then applies to all. */
  mergeDevices(fromDeviceId: string, intoDeviceId: string): Promise<SessionView>;
  /** Take a device out of the session with all its files; the originals stay. An undo step with a message. */
  removeDevice(deviceId: string): Promise<SessionView>;
  /** Name the researcher who carried the device; null = nobody. */
  setDevicePerson(deviceId: string, personId: string | null): Promise<SessionView>;
  /** Attach an image as a further part of a page to mainId; null detaches it. */
  setPartOf(sourceId: string, mainId: string | null): Promise<SessionView>;
  /** Treat an image as a diary page or as a photo (new short label, matching device). */
  setSourceKind(sourceId: string, kind: ImageKind): Promise<SessionView>;
  /** Mark a recording as the continuation of prevId; null detaches it. */
  setFollows(sourceId: string, prevId: string | null): Promise<SessionView>;
  /**
   * Set a device's offset from the reference clock by hand; null = offset unknown. With `dateShiftDays`, the
   * correction of the clock's date (`DeviceView.dateShiftDays`) is set in the same step: the whole days of an offset
   * typed as “1 T 0:12”.
   */
  setDeviceOffset(deviceId: string, offsetMs: number | null, dateShiftDays?: number): Promise<SessionView>;
  /**
   * Analyse audio tracks (envelope, idle gaps) and suggest anchors; how far it has come is said via `onAnalysisRun`.
   * `failed`: aggregate error (`main/ipc/sync.sourcesNotAnalyzed`) with one individual error per source not analysed;
   * null if all went through. Turn it into a `FeldspurError` with `restoreFromWire` before showing it. `cancelled`:
   * cancelled; what was analysed until then stays stored, suggestions are not made.
   */
  analyze(
    sessionId: string,
  ): Promise<{ sessionView: SessionView; analyzed: number; failed: WireError | null; cancelled?: boolean }>;
  /** Cancel the running audio analysis; audio tracks already analysed stay stored. */
  cancelAnalyze(sessionId: string): Promise<void>;
  /** The audio analysis that runs right now; `null` while none runs. */
  getAnalysisRun(): Promise<AnalysisRun | null>;
  /**
   * Hears the running audio analysis in full every time it changes: started, progress, “Abbrechen” asked for, and
   * `null` once it is over.
   *
   * @returns Stops listening.
   */
  onAnalysisRun(callback: (announcedRun: AnalysisRun | null) => void): () => void;
  /** Accept a suggestion as an anchor; further suggestions for the same device are thereby settled. */
  confirmAnchor(anchorId: string): Promise<SessionView>;
  /** Accept several suggestions in one step, the most confident per device; deleted ones are skipped. */
  confirmAnchors(sessionId: string, anchorIds: string[]): Promise<SessionView>;
  /** Discard a suggestion or delete an anchor. */
  removeAnchor(anchorId: string): Promise<SessionView>;
  /** Enter a time of day by hand or an announced time of day as time evidence. */
  addTimeEvidence(input: TimeEvidenceInput): Promise<SessionView>;
  /** Confirm an uncertain position as it was seen (`startPlainDateTimeMs` = the position seen). */
  confirmPlacement(sourceId: string, startPlainDateTimeMs: number): Promise<SessionView>;
  /** Decide which time applies when time evidence conflicts (evidenceId null = confirm the position as is). */
  decidePlacement(input: DecideInput): Promise<SessionView>;
  /** The same decision for several sources: for each source its evidence of kind `kind` applies. One undo step. */
  decideMany(input: DecideManyInput): Promise<SessionView>;
  /** Switch time evidence on or off; switched-off evidence does not count for the position. */
  setEvidenceEnabled(evidenceId: string, enabled: boolean): Promise<SessionView>;
  /**
   * Delete evidence entered by hand or withdraw a decision (“geprüft”, checked); evidence read from files can only be
   * switched off.
   */
  removeEvidence(evidenceId: string): Promise<SessionView>;
  addAnchor(input: AnchorInput): Promise<SessionView>;
  /** Replace an anchor or suggestion with a finely adjusted anchor. */
  replaceAnchor(anchorId: string, input: AnchorInput): Promise<SessionView>;
  /** Find the point in B that best matches the point in A (± `searchDurationMs` around `positionInBMediaMs`). */
  alignRefine(input: AlignRefineInput): Promise<AlignResult | null>;
  /** Set the volume setting of a source. */
  setVolumeSetting(sourceId: string, volumeSetting: VolumeSetting): Promise<SessionView>;
  /** Measure the volume level of a source (decodes the whole file). */
  measureVolumeLevel(sourceId: string): Promise<SessionView>;
  /**
   * Check all originals of a session: present, size and SHA-256 as when collected. video = with montage video (then
   * missing audio and video files also block the export).
   */
  checkOriginals(sessionId: string, video: boolean): Promise<OriginalsCheck>;
  /** Choose a folder and search it for missing originals; linked only with a matching checksum. null = cancelled. */
  searchOriginals(sessionId: string): Promise<{ sessionView: SessionView; result: OriginalsSearch } | null>;
  /** Choose a file for a source; linked only with a matching checksum, otherwise an error. null = cancelled. */
  relinkOriginal(sourceId: string): Promise<SessionView | null>;
  /**
   * “Neue Fassung übernehmen”: the file now at the source's path becomes its original (size and checksum are taken
   * over); one undo step. Returns the source's session as the UI shows it.
   */
  acceptOriginalVersion(sourceId: string): Promise<SessionView>;
  /** How the originals of the whole project stand (quick check), for the page “Originaldateien”. */
  getProjectOriginals(): Promise<ProjectOriginals>;
  /** Read every original of the project again (“Alle Prüfsummen prüfen”); progress via `onFileCheckRun`. */
  checkProjectOriginals(): Promise<ProjectOriginals>;
  /**
   * Choose a folder and search it for the project's missing or changed originals; linked only with a matching
   * checksum. With `dir`, only originals stored in that folder are searched for, and the dialog starts there.
   * null = cancelled.
   */
  searchProjectOriginals(dir?: string): Promise<{ originals: ProjectOriginals; result: OriginalsSearch } | null>;
  /** The check or search of originals that runs right now; `null` while none runs. */
  getFileCheckRun(): Promise<FileCheckRun | null>;
  /** The check or search of originals in full, whenever it changes; `null` once it is over. */
  onFileCheckRun(callback: (announcedRun: FileCheckRun | null) => void): () => void;
  /** Asks the running check over the whole project to stop; what was read so far counts. */
  cancelFileCheckRun(): Promise<void>;
  /**
   * “Ordner prüfen…” (check folder, issue #208): choose a folder (default `dir`) and check it against its
   * manifest-sha256.txt. null when the dialog is cancelled or with `cancelFolderCheck`; throws with an understandable
   * message if the list is missing.
   */
  checkFolder(dir?: string): Promise<FolderCheck | null>;
  cancelFolderCheck(): Promise<void>;
  onFolderCheckProgress(callback: (progress: FolderCheckProgress) => void): () => void;
}

/** Room “Transkription” (transcription): taking notes, diary, context, notes, import of finished transcripts. */
export interface TranscriptionApi {
  /** Set the margin note of a diary page ("10:12"); empty = remove. Creates an entry covering the whole page. */
  setDiaryNote(sourceId: string, notePlainTimeString: string): Promise<SessionView>;
  /** Set the page numbering of diary scans (several at once, e.g. when continuing the count). */
  setPageNumbering(items: PageNumberingInput[]): Promise<SessionView>;
  /** New diary entry with a frame; also returns the entry's id. */
  createDiaryEntry(sourceId: string, region: Region): Promise<{ sessionView: SessionView; entryId: string }>;
  /** Extend an entry by a frame, also on another page. */
  addDiaryRegion(entryId: string, sourceId: string, region: Region): Promise<SessionView>;
  /** Remove a frame; the last frame takes the entry with it. */
  removeDiaryRegion(entryId: string, index: number): Promise<SessionView>;
  /** Move or resize a frame (page and page number stay). */
  moveDiaryRegion(entryId: string, index: number, region: Region): Promise<SessionView>;
  /** Notebook page number on a frame; null = from the scan's numbering. */
  setDiaryRegionPage(entryId: string, index: number, pageNo: number | null): Promise<SessionView>;
  deleteDiaryEntry(entryId: string): Promise<SessionView>;
  patchDiaryEntry(entryId: string, patch: DiaryPatch): Promise<SessionView>;
  /** Treat as context (on) or back into the chronology; key = “source:…” or “entry:…”. */
  setContext(key: string, on: boolean): Promise<SessionView>;
  /** Title and “Entstanden” (created) of a context item. */
  setContextDetails(key: string, details: ContextDetails): Promise<SessionView>;
  /** Move a context item to position (1 … n). */
  moveContext(key: string, position: number): Promise<SessionView>;
  /** Sort context once by location. */
  sortContextByPage(sessionId: string): Promise<SessionView>;
  /** A diary entry's references to context items (replaces all). */
  setEntryRefs(entryId: string, refs: string[]): Promise<SessionView>;
  /** New context item as text without a scan; also returns its key. */
  createContextText(
    sessionId: string,
    input: { title: string; text: string },
  ): Promise<{ sessionView: SessionView; key: string }>;
  /**
   * Attach an automatic transcript (.srt, .vtt, .json, .tsv, e.g. Whisper) to a recording. Without path, the app asks
   * for the file. null = cancelled.
   */
  importTranscript(
    sourceId: string,
    options: { mode: TranscriptImportMode; path?: string },
  ): Promise<{ sessionView: SessionView; count: number; dropped: number } | null>;
  /** New transcript line; also returns the id. */
  addTranscriptLine(
    sourceId: string,
    line: { atMediaMs: number; speaker: string; text: string },
  ): Promise<{ sessionView: SessionView; lineId: string }>;
  updateTranscriptLine(lineId: string, patch: TranscriptPatch): Promise<SessionView>;
  deleteTranscriptLine(lineId: string): Promise<SessionView>;
  /** Create, change, delete a work note on a file or a point in it. */
  addSourceNote(sourceId: string, note: SourceNoteInput): Promise<SessionView>;
  updateSourceNote(noteId: string, patch: SourceNoteInput): Promise<SessionView>;
  deleteSourceNote(noteId: string): Promise<SessionView>;
  /**
   * Waveform peaks of a section of an audio or video source (ms from the start of the file). Decodes only the window;
   * up to about 2 min and 4000 bins this is quick.
   */
  waveformPeaks(sourceId: string, fromMediaMs: number, toMediaMs: number, buckets: number): Promise<Peaks>;
}

/** Room “Zeitachse” (timeline): episodes and envelopes. */
export interface TimelineApi {
  /**
   * Move one boundary (`edge`) of the episode whose boundary lies at `edgePlainDateTimeMs` to
   * `movedEdgePlainDateTimeMs`. Outward, Feldspur adds the stretch in the running recordings; inward, it removes it.
   */
  moveEpisodeEdge(
    sessionId: string,
    edge: EpisodeEdge,
    edgePlainDateTimeMs: number,
    movedEdgePlainDateTimeMs: number,
  ): Promise<SessionView>;
  /** Short episode around a time of day (loud spot in the silence), from all recordings running there. */
  addEpisodeAround(sessionId: string, plainDateTimeMs: number): Promise<SessionView>;
  /** Discard all manual adjustments to the episodes. */
  resetEpisodes(sessionId: string): Promise<SessionView>;
  /** Envelopes of the analysed audio tracks, four values per second (0–250, logarithmic). */
  envelopes(sessionId: string): Promise<Record<string, { rate: number; loudnessValues: Uint8Array }>>;
}

/** Rooms “Vorschau” (preview) and “Ausgabe” (output): watch the montage, export session and project. */
export interface OutputApi {
  /**
   * Session transcript without images and video, as it will appear in the document. realtime (default): everything in
   * real time; false = by episodes, only if the session forms episodes.
   */
  getSessionTranscriptPreview(sessionId: string, realtime?: boolean): Promise<SessionTranscriptPreview>;
  /** Last export compared with the current state and the chosen settings; null = never exported. */
  getExportStatus(sessionId: string, options: ExportRequestOptions): Promise<ExportStatus | null>;
  /** Numbers for the receipt card after the export (issue #192). */
  getExportCard(sessionId: string, options: ExportRequestOptions): Promise<ExportCard>;
  /**
   * Open a file of the last export with the default program (the viewer in the browser). Only files that belong to this
   * export; false if it does not exist (any more).
   */
  openExportFile(sessionId: string, name: string): Promise<boolean>;
  /** The montage for watching in the app (“Vorschau” step, preview), without rendering. */
  getWatchPreview(sessionId: string, realtime?: boolean): Promise<WatchPreview>;
  /**
   * Choose resolution and frame rate of the montage video for the whole project (issue #250); an undo step. Reply: the
   * new view of `sessionId` (with `montageFormat`).
   */
  setMontageFormat(sessionId: string, format: MontageFormat): Promise<SessionView>;
  /**
   * Write montage video, session transcript and companion log. Without dir the app asks for a folder; inside it a
   * subfolder per session is created. null = no folder chosen; { cancelled } = cancelled with cancelExport. With
   * reuseDir, without a dialog into the folder of the last export if it still exists; otherwise the dialog starts
   * there. The first step after choosing the folder is checking the originals; if that finds something, { originals,
   * parentDir } comes back (unless acceptOriginals skips findings).
   */
  exportSession(sessionId: string, options: ExportRequest): Promise<ExportRunResult | null>;
  /** Cancel the running export; ffmpeg is stopped, the export does not count as finished. */
  cancelExport(sessionId: string): Promise<void>;
  onExportProgress(callback: (progress: ExportProgress) => void): () => void;
  /**
   * “Alle Einsätze ausgeben…” (export all sessions, issue #209): the sessions `sessionIds` into a shared project
   * folder, one subfolder per session, with a LIESMICH (readme) on top. Asks for the folder unless `dir` names the
   * project folder. Sessions already there in their current state stay untouched. null = no folder chosen.
   */
  exportProject(sessionIds: string[], options: ProjectExportRequest): Promise<ProjectExportResult | null>;
  /**
   * Cancel “Alle Einsätze ausgeben…” (export all sessions): the running session is cancelled, no further ones start.
   */
  cancelProjectExport(): Promise<void>;
  onProjectExportProgress(callback: (progress: ProjectExportProgress) => void): () => void;
  /**
   * Open the LIESMICH (readme) of the most recently written project folder in the browser; false if it does not exist.
   */
  openProjectReadme(): Promise<boolean>;
  /**
   * The UI draws the montage video's overlays. Reverse direction: during the export the main process asks
   * (`askRenderer`, `apps/desktop/src/main/export.ts`), `render` delivers one PNG per image.
   */
  onOverlayRequest(
    render: (timeline: unknown, frames: unknown[], format: unknown) => Promise<Uint8Array[]>,
  ): () => void;
  /** The UI draws image sections that ffmpeg cannot read (PDF pages) as JPEG. */
  onStillRequest(render: (ref: unknown, pdf: boolean) => Promise<Uint8Array>): () => void;
}

/**
 * Everything the UI can ask of the main process; available in the window as `window.feldspur`. Composed of the partial
 * interfaces above, one per UI area. Where a call is answered is noted at `IPC` (`apps/desktop/src/shared/api/ipc.ts`).
 *
 * Calls that change data are one undo step each and mostly reply with the new `SessionView`. The `on…` methods register
 * a listener and return the function for unsubscribing.
 */
export interface FeldspurApi extends ProjectApi, SessionApi, MaterialApi, TranscriptionApi, TimelineApi, OutputApi {}
