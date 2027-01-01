/**
 * What the cards and links of the room “Ausgabe” can ask the room to do; built once for the whole room
 * (`useExportRoomActions.ts`).
 */
import type {
  LastSessionExport,
  ProjectExportDefaults,
  SessionExportOutcome,
  SessionExportOverview,
  SessionExportRequest,
} from "../../../../shared/api/index.ts";
import { getSessionExportFolderPath } from "./sessionExportFolderPath.ts";
import type { ExportRoomState } from "./exportRoomState.ts";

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
}

/**
 * The request that tries a stopped export again: into the same folder, with the same deviations from the defaults
 * (“Dieses Mal in 540p ausgeben”), unless another resolution was chosen since: the later choice counts.
 */
export function getRepeatedRequest(
  { targetExportFolder, overrides, startDefaults }: Exclude<SessionExportOutcome, { outcomeKind: "written" }>,
  { videoHeight }: ProjectExportDefaults,
): SessionExportRequest {
  return {
    targetExportFolder,
    overrides: startDefaults.videoHeight === videoHeight ? overrides : undefined,
  };
}

/** The folder the check offers first: the one of the export shown, otherwise the one the next export writes. */
export function getSuggestedCheckFolder(
  { sessionExportFolder }: SessionExportOverview,
  shownExport: LastSessionExport | null,
): string | undefined {
  if (shownExport) return shownExport.folder;
  return sessionExportFolder ? getSessionExportFolderPath(sessionExportFolder) : undefined;
}

/** What “Ausgeben” asks for: the stopped export again, the folder chosen for this one time, or simply the defaults. */
export function getNextRequest(
  exportRoomState: ExportRoomState,
  projectExportDefaults: ProjectExportDefaults,
): SessionExportRequest {
  if (exportRoomState.roomStateKind === "stopped")
    return getRepeatedRequest(exportRoomState.sessionExportOutcome, projectExportDefaults);
  // The folder the room shows, named outright: whatever happens meanwhile, the export goes nowhere else.
  return exportRoomState.roomStateKind === "oneTime" ? { targetExportFolder: exportRoomState.oneTimeExportFolder } : {};
}
