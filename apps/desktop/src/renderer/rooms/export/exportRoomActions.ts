/**
 * What the cards and links of the room “Ausgabe” can ask the room to do; built once for the whole room
 * (`useExportRoomActions.ts`).
 */
import type { ProjectExportDefaults, SessionExportOutcome, SessionExportRequest } from "../../../shared/api.ts";

/**
 * The request that tries a stopped export again: into the same folder, with the same deviations from the defaults
 * (“Dieses Mal in 540p ausgeben”), unless another resolution was chosen since: the later choice counts.
 */
export const getRepeatedRequest = (
  { targetExportFolder, overrides, startDefaults }: Exclude<SessionExportOutcome, { outcomeKind: "written" }>,
  { videoHeight }: ProjectExportDefaults,
): SessionExportRequest => ({
  targetExportFolder,
  overrides: startDefaults.videoHeight === videoHeight ? overrides : undefined,
});

/** The calls of the room “Ausgabe” that its parts trigger with a button or link. */
export interface ExportRoomActions {
  /** Starts the export with what differs from the defaults this one time; does nothing while an export runs. */
  startExport: (request?: SessionExportRequest) => void;
  /** Closes the card about a held, failed or cancelled export, or one into another folder this one time. */
  dismissOutcome: () => void;
  /** Shows the folder of an export of the session in the file manager. */
  showSessionExportFolder: (folder: string) => void;
  /** Shows in the file manager what the person has to clear after the session's export failed. */
  showPathToFix: () => void;
  /** Copies a text to the clipboard and says “Kopiert”. */
  copyText: (text: string) => void;
  /** Opens a section of the handbook in the browser, by the id of its heading. */
  openHandbookSection: (anchor: string) => void;
  /** Opens the list “Offen” in the header. */
  showOpenWork: () => void;
}
