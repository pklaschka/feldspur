/** The part of `FeldspurApi` (`bridge.ts`) for the rooms “Vorschau” (preview) and “Ausgabe” (export). */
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
  ProjectExportDefaults,
  ExportFolderCheckRun,
  ExportRun,
  OneTimeExportFolderAnswer,
  ProjectExportRequest,
  ProjectExportOutcome,
  ProjectExportOverview,
  SessionExportRequest,
  SessionExportOutcome,
  SessionExportOverview,
} from "./export.ts";
import type { ImageRefJPEGFailure, SessionPreview } from "./preview.ts";

/** Rooms “Vorschau” (preview) and “Ausgabe” (export): watch the montage, export session and project. */
export interface ExportApi {
  /**
   * What the room “Vorschau” (preview) shows of a session: the viewer and the montage for playing from the originals,
   * without rendering anything.
   *
   * @param montageMode In real time or cut by episodes; a session that forms no episodes always plays in real time.
   */
  getSessionPreview(sessionId: string, montageMode: MontageMode): Promise<SessionPreview>;
  /** Notes in the work log that a picture of the preview could not be drawn: the UI has no log of its own. */
  logImageRefJPEGFailure(imageRefJPEGFailure: ImageRefJPEGFailure): Promise<void>;

  /** What the project exports by default (= „Vorgaben für die Ausgabe“), including its export folder. */
  getProjectExportDefaults(): Promise<ProjectExportDefaults>;
  /**
   * Changes the defaults for all sessions; one undo step (“Vorgaben für die Ausgabe geändert”). Switching the montage
   * video off switches the viewer off, switching the viewer on switches the montage video on.
   *
   * @returns The defaults after the change.
   */
  setProjectExportDefaults(patch: Partial<ProjectExportDefaults>): Promise<ProjectExportDefaults>;
  /** The system's folder dialog, then `setProjectExportDefaults({ exportFolder })`; null: the dialog was cancelled. */
  chooseExportFolder(): Promise<ProjectExportDefaults | null>;
  /**
   * How large the montage video becomes per hour with the defaults, in bytes (“etwa 0,6 GB je Stunde”), with what this
   * computer learned from earlier exports.
   */
  getMontageVideoBytesPerHour(): Promise<number>;

  /** Everything the room “Ausgabe” shows of a session while no export of it runs. */
  getSessionExportOverview(sessionId: string): Promise<SessionExportOverview>;
  /**
   * Last export into the project's export folder compared with the session and the defaults as they are now; null if
   * there is none.
   */
  getExportStatus(sessionId: string): Promise<ExportStatus | null>;
  /**
   * Open a file of the session's export into `folder` with the default program (the viewer in the browser); false
   * if it is not there, or if no export of the session went into that folder.
   */
  openExportFile(sessionId: string, folder: string, exportFileKind: ExportFileKind): Promise<boolean>;
  /** Show `folder`, that of an export of the session, in the file manager; false as for `openExportFile`. */
  showSessionExportFolder(sessionId: string, folder: string): Promise<boolean>;

  /**
   * The system's folder dialog for a folder the session's next export goes into this one time; starts nothing. From then
   * on `getSessionExportOverview` speaks of that folder, until an export into it is finished, `forgetOneTimeExportFolder` or
   * the project closes.
   */
  chooseOneTimeExportFolder(sessionId: string): Promise<OneTimeExportFolderAnswer>;
  /** The session's next export goes into the project's export folder again. */
  forgetOneTimeExportFolder(sessionId: string): Promise<void>;
  /**
   * Exports a session into its subfolder of the export folder; asks for the folder if none is chosen (and keeps it as
   * the default). Progress via `onExportRun`. Whatever goes wrong during the export is an outcome, not an error; only
   * a call that cannot start (another export is running) is rejected.
   *
   * @returns How it ended, once it is over; null: the folder dialog was cancelled, nothing started.
   */
  exportSession(sessionId: string, request: SessionExportRequest): Promise<SessionExportOutcome | null>;
  /** How the last export of the session ended, for a window that was reloaded; null: nothing left to say. */
  getSessionExportOutcome(sessionId: string): Promise<SessionExportOutcome | null>;
  /** Forgets how the last export of the session ended: the note about it was closed. */
  dismissSessionExportOutcome(sessionId: string): Promise<void>;
  /**
   * Shows in the file manager what the person has to clear after an export stopped (`pathToFix` of its outcome), marked
   * in its folder. The main process looks up the path itself.
   *
   * @param sessionId The session whose export failed; null: the last export of all sessions.
   * @returns false if neither the file nor its folder is there any more.
   */
  showPathToFix(sessionId: string | null): Promise<boolean>;
  /** The export that runs right now, of a session or of all; `null` while none runs. */
  getExportRun(): Promise<ExportRun | null>;
  /** The running export in full, whenever it changes; `null` once it is over. */
  onExportRun(callback: (exportRun: ExportRun | null) => void): () => void;
  /** Asks the running export to stop, whichever it is; ffmpeg is stopped, finished files stay in the folder. */
  cancelExportRun(): Promise<void>;

  /** What the dialog “Alle Einsätze ausgeben” (export all sessions, issue #209) shows before it starts. */
  getProjectExportOverview(): Promise<ProjectExportOverview>;
  /**
   * Exports the chosen sessions into the export folder, one subfolder per session, with a shared LIESMICH (readme) on
   * top. Sessions already there in their current state stay untouched. Progress via `onExportRun`.
   *
   * A folder that cannot be used is an outcome as well (`exportFolderError`), not an error.
   *
   * @returns What became of each session, once it is over; null: the folder dialog was cancelled, nothing started.
   */
  exportProject(request: ProjectExportRequest): Promise<ProjectExportOutcome | null>;
  /** How the last export of all sessions ended, for a window that was reloaded; null: nothing left to say. */
  getProjectExportOutcome(): Promise<ProjectExportOutcome | null>;
  /** Forgets how the last export of all sessions ended: the dialog about it was closed. */
  dismissProjectExportOutcome(): Promise<void>;
  /** Open the shared LIESMICH (readme) of the last export of all sessions in the browser; false if it is not there. */
  openProjectReadme(): Promise<boolean>;
  /** Show the export folder of the last export of all sessions in the file manager; false if it is not there. */
  showProjectExportFolder(): Promise<boolean>;

  /**
   * “Prüfsummen einer Ausgabe prüfen…” (issue #208): choose a folder and check it against its manifest-sha256.txt. Needs no open
   * project. Progress via `onExportFolderCheckRun`; rejected if the folder has no checksum list.
   *
   * @param suggestedFolder Where the folder dialog starts.
   * @returns null: the dialog or the check was cancelled.
   */
  checkExportFolder(suggestedFolder?: string): Promise<FolderCheck | null>;
  /** The check of an export folder that runs right now; `null` while none runs. */
  getExportFolderCheckRun(): Promise<ExportFolderCheckRun | null>;
  /** The check of an export folder in full, whenever it changes; `null` once it is over. */
  onExportFolderCheckRun(callback: (exportFolderCheckRun: ExportFolderCheckRun | null) => void): () => void;
  /** Asks the running check of an export folder to stop. */
  cancelExportFolderCheck(): Promise<void>;

  /**
   * The UI draws the montage video's overlays. Reverse direction: during the export the main process asks
   * (`askRenderer`, `apps/desktop/src/main/export/export-renderer-bridge.ts`), `render` delivers one PNG per frame.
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
  onImageRefJPEGRequest(render: (imageRef: ImageRef, isPDF: boolean) => Promise<Uint8Array | null>): () => void;
}
