/**
 * The one state the room “Ausgabe” is in, from what the main process says: what the room shows of the session
 * (`SessionExportOverview`), the export that runs (`ExportRun`) and how the last one ended (`SessionExportOutcome`).
 * A pure function, so the order of the states can be tested without the room.
 */
import type {
  LastSessionExport,
  ExportRun,
  SessionExportability,
  SessionExportOutcome,
  SessionExportOverview,
} from "../../../shared/api.ts";

/** The outcomes of an export the room keeps showing until the next one or until they are closed. */
type LastingSessionExportOutcome = Exclude<SessionExportOutcome, { kind: "written" }>;

/**
 * The state of the room “Ausgabe” of a session, each with what its card shows. In the order they win over each other:
 * a session with nothing to export, the running export, an export that stopped (held, failed, cancelled), then what
 * the last export says (never exported, stale, current).
 */
export type ExportRoomState =
  /** No source has a time of day, or there is only context. */
  | { kind: "nothingToExport"; exportability: Exclude<SessionExportability, "exportable"> }
  /** The export of this session runs. */
  | { kind: "running"; exportRun: ExportRun }
  /** The originals check found something, the export failed, or it was cancelled. */
  | { kind: "stopped"; sessionExportOutcome: LastingSessionExportOutcome }
  | { kind: "neverExported" }
  /** The last export no longer matches, or files of it are missing in the folder. */
  | { kind: "stale"; lastExport: LastSessionExport }
  /**
   * The last export matches (“Der Ordner steht.”); `writtenOutcome` is there directly after an export, for the row
   * “Originale geprüft”.
   */
  | {
      kind: "current";
      lastExport: LastSessionExport;
      writtenOutcome: Extract<SessionExportOutcome, { kind: "written" }> | null;
    };

/** Whether the last export differs from the session and the defaults, or lost files. */
const isStale = (lastExport: LastSessionExport) =>
  lastExport.staleReasons.length > 0 || lastExport.missingFileNames.length > 0;

/**
 * Chooses the state of the room.
 *
 * @param sessionId The session the room shows; an export of another session leaves the room in its usual state.
 * @param exportRun The export that runs, of whichever session or of all; `null`: none.
 * @param sessionExportOutcome How the session's last export ended; `null`: nothing left to say.
 */
export function getExportRoomState(
  sessionId: string,
  sessionExportOverview: SessionExportOverview,
  exportRun: ExportRun | null,
  sessionExportOutcome: SessionExportOutcome | null,
): ExportRoomState {
  const { exportability, lastExport } = sessionExportOverview;
  // First of all: whatever happens to the session meanwhile, its running export must stay in sight and be cancellable.
  if (exportRun?.sessionId === sessionId) return { kind: "running", exportRun };
  if (exportability !== "exportable") return { kind: "nothingToExport", exportability };
  if (sessionExportOutcome && sessionExportOutcome.kind !== "written") return { kind: "stopped", sessionExportOutcome };
  if (!lastExport) return { kind: "neverExported" };
  if (isStale(lastExport)) return { kind: "stale", lastExport };
  return { kind: "current", lastExport, writtenOutcome: sessionExportOutcome };
}

/**
 * Whether only text changed since the last export: the montage ID differs in its third block alone, so the montage
 * video stays in the folder (design `ordner-nur-text`).
 */
export function isOnlyTextChanged(lastExport: LastSessionExport): boolean {
  return lastExport.montageIdChange.textBlock && !lastExport.montageIdChange.videoBlocks;
}
