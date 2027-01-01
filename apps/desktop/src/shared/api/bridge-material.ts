/** The part of `FeldspurApi` (`bridge.ts`) for the room “Material”. */
import type { WireError } from "@feldspur/core/errors";
import type { StampMeaning, VolumeSetting } from "@feldspur/core";
import type {
  DecideInput,
  DecideManyInput,
  Collecting,
  ImageKind,
  PickKind,
  TimeEvidenceInput,
  VolumeLevelsMeasurement,
} from "./material.ts";
import type {
  AutomaticAlignmentRequest,
  AutomaticAlignmentResult,
  AnalysisRun,
  AnchorInput,
  AnchorSearchIssue,
} from "./clocks.ts";
import type { OriginalsCheck, FileCheckRun, OriginalsSearchResult, ProjectOriginals } from "./originals.ts";
import type { ImportResult, SessionMoved, SessionView } from "./session.ts";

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
   * Listens to the collecting run in full every time it changes: started, progress, “Abbrechen” asked for, and `null`
   * once it is over (taken over, cancelled or failed).
   *
   * @returns Stops listening.
   */
  onCollecting(callback: (collecting: Collecting | null) => void): () => void;
  /** Make this device the session's reference clock. */
  setAsReferenceClock(deviceId: string): Promise<SessionView>;
  renameDevice(deviceId: string, label: string): Promise<SessionView>;
  /** Convert the device's timestamps marked as UTC (true) or read them as local time (false). */
  setDeviceUTC(deviceId: string, timestampsAreUTC: boolean): Promise<SessionView>;
  /** Time zone of the device clock (IANA); null = as the session. */
  setDeviceTimeZone(deviceId: string, timeZone: string | null): Promise<SessionView>;
  /** The device clock was set to a wrong day: add `days` (real day minus shown day) to all it shows; 0 = none. */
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
   * Move files into another session, or into a new one made for them (`{ newTitle }`; its date follows the
   * material, so it gets the day of the earliest recording). One undo step with a message. Anchors and follow-up links
   * to files that stay are cut.
   */
  moveSourcesToSession(sourceIds: string[], target: string | { newTitle: string }): Promise<SessionMoved>;
  /** Treat several images as diary pages or as photos at once (one undo step). */
  setSourcesKind(sourceIds: string[], sourceKind: ImageKind): Promise<SessionView>;
  /** Put all sources of `fromDeviceId` under `intoDeviceId`; its clock offset then applies to all. */
  mergeDevices(fromDeviceId: string, intoDeviceId: string): Promise<SessionView>;
  /** Take a device out of the session with all its files; the originals stay. An undo step with a message. */
  removeDevice(deviceId: string): Promise<SessionView>;
  /** Name the researcher who carried the device; null = nobody. */
  setDevicePerson(deviceId: string, personId: string | null): Promise<SessionView>;
  /**
   * Give an image its main image: it becomes a further image of that page, or joins the stack of that photo; null
   * detaches it. Its description joins that of the main image.
   */
  setMainImage(sourceId: string, mainImageId: string | null): Promise<SessionView>;
  /** Stack photos that show the same (one undo step); the first is on top. */
  stackPhotos(sourceIdsTopFirst: string[]): Promise<SessionView>;
  /**
   * Make another image the main image of its photo stack: it is then on top, and the stack takes its time and short
   * label.
   */
  setPhotoStackMainImage(sourceId: string): Promise<SessionView>;
  /** Treat an image as a diary page or as a photo (new short label, matching device). */
  setSourceKind(sourceId: string, sourceKind: ImageKind): Promise<SessionView>;
  /** Say in words what an image shows (“Bildbeschreibung”); empty removes the description. */
  setImageDescription(sourceId: string, imageDescription: string): Promise<SessionView>;
  /** Mark a recording as the continuation of prevId; null detaches it. */
  setFollows(sourceId: string, prevId: string | null): Promise<SessionView>;
  /**
   * Chain several recordings in one undo step: each continues the one before it. The first one keeps what it continued,
   * and a recording outside the chain that continued one of them now continues the last one.
   */
  chainRecordings(sourceIdsInOrder: string[]): Promise<SessionView>;
  /**
   * Separate recordings of one chain in one undo step. Links to other recordings stay, unless they connect two of
   * these.
   */
  separateRecordings(sourceIds: string[]): Promise<SessionView>;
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
   * cancelled; what was analysed until then stays stored, suggestions are not made. `anchorSearchIssue`: why no two
   * recordings were compared; null once some were.
   */
  analyze(sessionId: string): Promise<{
    sessionView: SessionView;
    analyzed: number;
    failed: WireError | null;
    anchorSearchIssue: AnchorSearchIssue | null;
    cancelled?: boolean;
  }>;
  /** Cancel the running audio analysis; audio tracks already analysed stay stored. */
  cancelAnalyze(sessionId: string): Promise<void>;
  /** The audio analysis that runs right now; `null` while none runs. */
  getAnalysisRun(): Promise<AnalysisRun | null>;
  /**
   * Listens to the running audio analysis in full every time it changes: started, progress, “Abbrechen” asked for, and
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
  /**
   * The same decision for several sources: for each source its evidence of kind `evidenceKind` applies. One undo step.
   */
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
  findAutomaticAlignment(input: AutomaticAlignmentRequest): Promise<AutomaticAlignmentResult | null>;
  /** Set the volume setting of a source. */
  setVolumeSetting(sourceId: string, volumeSetting: VolumeSetting): Promise<SessionView>;
  /** Measure the volume level of a source (decodes the whole file). */
  measureVolumeLevel(sourceId: string): Promise<SessionView>;
  /**
   * Measure the volume level of every recording of a session on “automatisch” that has none yet (decodes each whole
   * file, one after the other). Finds no suggestions for the clocks. `failed`: one aggregate error for the files that
   * could not be read, which stay unmeasured; `null` when every file was measured.
   */
  measureVolumeLevels(sessionId: string): Promise<{ sessionView: SessionView; failed: WireError | null }>;
  /**
   * Listens to how far “Alle Dateien messen” has come (`measureVolumeLevels`): before each file and once all are done.
   *
   * @returns Stops listening.
   */
  onVolumeLevelsMeasurement(callback: (measurement: VolumeLevelsMeasurement) => void): () => void;
  /**
   * Check all originals of a session: present, size and SHA-256 as when collected. video = with montage video (then
   * missing audio and video files also block the export).
   */
  checkOriginals(sessionId: string, video: boolean): Promise<OriginalsCheck>;
  /** Choose a folder and search it for missing originals; linked only with a matching checksum. null = cancelled. */
  searchOriginals(
    sessionId: string,
  ): Promise<{ sessionView: SessionView; originalsSearchResult: OriginalsSearchResult } | null>;
  /** Choose a file for a source; linked only with a matching checksum, otherwise an error. null = cancelled. */
  relinkOriginal(sourceId: string): Promise<SessionView | null>;
  /**
   * “Neue Fassung übernehmen”: the file now at the source's path becomes its original (size and checksum are taken
   * over); one undo step. Returns the source's session as the UI shows it.
   */
  acceptOriginalVersion(sourceId: string): Promise<SessionView>;
  /** The state of the originals of the whole project (quick check), for the page “Originaldateien”. */
  getProjectOriginals(): Promise<ProjectOriginals>;
  /** Read every original of the project again (“Alle Prüfsummen prüfen”); progress via `onFileCheckRun`. */
  checkProjectOriginals(): Promise<ProjectOriginals>;
  /**
   * Choose a folder and search it for the project's missing or changed originals; linked only with a matching
   * checksum. With `folder`, only originals stored in that folder are searched for, and the dialog starts there.
   * null = cancelled.
   */
  searchProjectOriginals(
    folder?: string,
  ): Promise<{ originals: ProjectOriginals; originalsSearchResult: OriginalsSearchResult } | null>;
  /** The check or search of originals that runs right now; `null` while none runs. */
  getFileCheckRun(): Promise<FileCheckRun | null>;
  /** The check or search of originals in full, whenever it changes; `null` once it is over. */
  onFileCheckRun(callback: (announcedRun: FileCheckRun | null) => void): () => void;
  /** Asks the running check over the whole project to stop; what was read so far counts. */
  cancelFileCheckRun(): Promise<void>;
}
