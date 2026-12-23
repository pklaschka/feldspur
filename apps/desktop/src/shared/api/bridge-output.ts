/** The part of `FeldspurApi` (`bridge.ts`) for the rooms “Vorschau” (preview) and “Ausgabe” (output). */
import type { MontageMode } from "@feldspur/core/montage";
import type { ExportStatus, MontageFormat } from "@feldspur/media";
import type {
  ExportChoices,
  ExportProgress,
  ExportRequest,
  ExportRequestOptions,
  ExportRunResult,
  ProjectExportProgress,
  ProjectExportRequest,
  ProjectExportResult,
  SessionPreview,
  SessionTranscriptPreview,
} from "./output.ts";
import type { ExportCard } from "./project.ts";
import type { SessionView } from "./session.ts";

/** Rooms “Vorschau” (preview) and “Ausgabe” (output): watch the montage, export session and project. */
export interface OutputApi {
  /**
   * Session transcript without images and video, as it will appear in the document.
   *
   * @param montageMode Real time by default; cut by episodes only if the session forms episodes.
   */
  getSessionTranscriptPreview(sessionId: string, montageMode?: MontageMode): Promise<SessionTranscriptPreview>;
  /**
   * Last export compared with the current state and the chosen settings; null = never exported. Settings left out
   * count as on (`ExportChoices`).
   */
  getExportStatus(sessionId: string, options: ExportChoices): Promise<ExportStatus | null>;
  /** Numbers for the receipt card after the export (issue #192). */
  getExportCard(sessionId: string, options: ExportRequestOptions): Promise<ExportCard>;
  /**
   * Open a file of the last export with the default program (the viewer in the browser). Only files that belong to this
   * export; false if it does not exist (any more).
   */
  openExportFile(sessionId: string, name: string): Promise<boolean>;
  /**
   * What the room “Vorschau” (preview) shows of a session: the viewer and the montage for playing from the originals,
   * without rendering anything.
   *
   * @param montageMode In real time or cut by episodes; a session that forms no episodes always plays in real time.
   */
  getSessionPreview(sessionId: string, montageMode: MontageMode): Promise<SessionPreview>;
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
