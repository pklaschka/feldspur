/**
 * What the cards and links of the room “Ausgabe” can ask the room to do; built once for the whole room
 * (`useExportRoomActions.ts`).
 */
import type { SessionExportOutcome, SessionExportRequest } from "../../../shared/api.ts";

/**
 * The request that tries a stopped export again: into the same folder, with the same deviations from the defaults
 * (“Dieses Mal in 540p ausgeben”).
 */
export const getRepeatedRequest = ({
  targetExportDir,
  overrides,
}: Exclude<SessionExportOutcome, { kind: "written" }>): SessionExportRequest => ({ targetExportDir, overrides });

/** The calls of the room “Ausgabe” that its parts trigger with a button or link. */
export interface ExportRoomActions {
  /** Starts the export with what differs from the defaults this one time; does nothing while an export runs. */
  startExport: (request?: SessionExportRequest) => void;
  /** Closes the card about a held, failed or cancelled export. */
  dismissOutcome: () => void;
  /** Copies a text to the clipboard and says “Kopiert”. */
  copyText: (text: string) => void;
  /** Opens a section of the handbook in the browser, by the id of its heading. */
  openHandbookSection: (anchor: string) => void;
  /** Opens the list “Offen” in the header. */
  showOpenWork: () => void;
}
