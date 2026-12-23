/** The part of `FeldspurApi` (`bridge.ts`) for the rooms “Vorschau” (preview) and “Ausgabe” (output). */
import type { MontageMode } from "@feldspur/core/montage";
import type {
  ExportFileKind,
  ExportStatus,
  FolderCheck,
  ImageRef,
  MontageFormat,
  OverlayFrame,
  OverlayHeader,
} from "@feldspur/media";
import type {
  ExportDefaults,
  OutputFolderCheckRun,
  OutputRun,
  ProjectExportRequest,
  ProjectExportResult,
  ProjectOutputOverview,
  SessionExportRequest,
  SessionOutputOutcome,
  SessionOutputOverview,
} from "./output.ts";
import type { SessionPreview } from "./preview.ts";

/** Rooms “Vorschau” (preview) and “Ausgabe” (output): watch the montage, export session and project. */
export interface OutputApi {
  /**
   * What the room “Vorschau” (preview) shows of a session: the viewer and the montage for playing from the originals,
   * without rendering anything.
   *
   * @param montageMode In real time or cut by episodes; a session that forms no episodes always plays in real time.
   */
  getSessionPreview(sessionId: string, montageMode: MontageMode): Promise<SessionPreview>;

  /** What the project exports by default (= „Vorgaben für die Ausgabe“), including its output folder. */
  getExportDefaults(): Promise<ExportDefaults>;
  /**
   * Changes the defaults for all sessions; one undo step (“Vorgaben für die Ausgabe geändert”). Switching the montage
   * video off switches the viewer off, switching the viewer on switches the montage video on.
   *
   * @returns The defaults after the change.
   */
  setExportDefaults(patch: Partial<ExportDefaults>): Promise<ExportDefaults>;
  /** The system's folder dialog, then `setExportDefaults({ outputDir })`; null: the dialog was cancelled. */
  chooseOutputDir(): Promise<ExportDefaults | null>;
  /**
   * How large the montage video becomes per hour with the defaults, in bytes (“etwa 0,6 GB je Stunde”), with what this
   * computer learned from earlier exports.
   */
  getMontageVideoBytesPerHour(): Promise<number>;

  /** Everything the room “Ausgabe” shows of a session while no export of it runs. */
  getSessionOutputOverview(sessionId: string): Promise<SessionOutputOverview>;
  /** Last export compared with the session and the defaults as they are now; null = never exported. */
  getExportStatus(sessionId: string): Promise<ExportStatus | null>;
  /** Open a file of the last export with the default program (the viewer in the browser); false if it is not there. */
  openExportFile(sessionId: string, exportFileKind: ExportFileKind): Promise<boolean>;
  /** Show the folder of the session's last export in the file manager; false if it is not there. */
  showSessionOutputDir(sessionId: string): Promise<boolean>;

  /**
   * Exports a session into its subfolder of the output folder; asks for the folder if none is chosen (and keeps it as
   * the default). Progress via `onOutputRun`. Whatever goes wrong during the export is an outcome, not an error; only
   * a call that cannot start (another export is running) is rejected.
   *
   * @returns How it ended, once it is over; null: the folder dialog was cancelled, nothing started.
   */
  exportSession(sessionId: string, request: SessionExportRequest): Promise<SessionOutputOutcome | null>;
  /** How the last export of the session ended, for a window that was reloaded; null: nothing left to say. */
  getSessionOutputOutcome(sessionId: string): Promise<SessionOutputOutcome | null>;
  /** Forgets how the last export of the session ended: the note about it was closed. */
  dismissSessionOutputOutcome(sessionId: string): Promise<void>;
  /** The export that runs right now, of a session or of all; `null` while none runs. */
  getOutputRun(): Promise<OutputRun | null>;
  /** The running export in full, whenever it changes; `null` once it is over. */
  onOutputRun(callback: (outputRun: OutputRun | null) => void): () => void;
  /** Asks the running export to stop, whichever it is; ffmpeg is stopped, finished files stay in the folder. */
  cancelOutputRun(): Promise<void>;

  /** What the dialog “Alle Einsätze ausgeben” (export all sessions, issue #209) shows before it starts. */
  getProjectOutputOverview(): Promise<ProjectOutputOverview>;
  /**
   * Exports the chosen sessions into the output folder, one subfolder per session, with a shared LIESMICH (readme) on
   * top. Sessions already there in their current state stay untouched. Progress via `onOutputRun`.
   *
   * @returns What became of each session, once it is over; null: the folder dialog was cancelled, nothing started.
   */
  exportProject(request: ProjectExportRequest): Promise<ProjectExportResult | null>;
  /** How the last export of all sessions ended, for a window that was reloaded; null: nothing left to say. */
  getProjectOutputOutcome(): Promise<ProjectExportResult | null>;
  /** Forgets how the last export of all sessions ended: the dialog about it was closed. */
  dismissProjectOutputOutcome(): Promise<void>;
  /** Open the shared LIESMICH (readme) of the last export of all sessions in the browser; false if it is not there. */
  openProjectReadme(): Promise<boolean>;
  /** Show the output folder of the last export of all sessions in the file manager; false if it is not there. */
  showProjectOutputDir(): Promise<boolean>;

  /**
   * “Prüfsummen prüfen…” (issue #208): choose a folder and check it against its manifest-sha256.txt. Needs no open
   * project. Progress via `onOutputFolderCheckRun`; rejected if the folder has no checksum list.
   *
   * @param suggestedDir Where the folder dialog starts.
   * @returns null: the dialog or the check was cancelled.
   */
  checkOutputFolder(suggestedDir?: string): Promise<FolderCheck | null>;
  /** The check of an output folder that runs right now; `null` while none runs. */
  getOutputFolderCheckRun(): Promise<OutputFolderCheckRun | null>;
  /** The check of an output folder in full, whenever it changes; `null` once it is over. */
  onOutputFolderCheckRun(callback: (outputFolderCheckRun: OutputFolderCheckRun | null) => void): () => void;
  /** Asks the running check of an output folder to stop. */
  cancelOutputFolderCheck(): Promise<void>;

  /**
   * The UI draws the montage video's overlays. Reverse direction: during the export the main process asks
   * (`askRenderer`, `apps/desktop/src/main/export-renderer-bridge.ts`), `render` delivers one PNG per frame.
   */
  onOverlayRequest(
    render: (
      overlayHeader: OverlayHeader,
      overlayFrames: OverlayFrame[],
      montageFormat: MontageFormat,
    ) => Promise<Uint8Array[]>,
  ): () => void;
  /**
   * The UI draws pictures that ffmpeg cannot read (PDF pages) as JPEG; null if it cannot either, then the export goes
   * on without the picture.
   */
  onStillRequest(render: (imageRef: ImageRef, isPDF: boolean) => Promise<Uint8Array | null>): () => void;
}
