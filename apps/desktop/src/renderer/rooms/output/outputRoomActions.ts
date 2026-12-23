/** What the cards and links of the room “Ausgabe” can ask the room to do; the room builds it once (`Room.tsx`). */
import type { SessionExportRequest } from "../../../shared/api.ts";

/** The calls of the room “Ausgabe” that its parts trigger with a button or link. */
export interface OutputRoomActions {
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
