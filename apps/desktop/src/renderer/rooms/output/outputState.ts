/**
 * The one state the room “Ausgabe” is in, from what the main process says: what the room shows of the session
 * (`SessionOutputOverview`), the export that runs (`OutputRun`) and how the last one ended (`SessionOutputOutcome`).
 * A pure function, so the order of the states can be tested without the room.
 */
import type {
  LastSessionExport,
  OutputRun,
  SessionExportability,
  SessionOutputOutcome,
  SessionOutputOverview,
} from "../../../shared/api.ts";

/** The outcomes of an export the room keeps showing until the next one or until they are closed. */
type LastingSessionOutputOutcome = Exclude<SessionOutputOutcome, { kind: "written" }>;

/**
 * The state of the room “Ausgabe” of a session, each with what its card shows. In the order they win over each other:
 * a session with nothing to export, the running export, an export that stopped (held, failed, cancelled), then what
 * the last export says (never exported, stale, current).
 */
export type OutputRoomState =
  /** No source has a time of day, or there is only context. */
  | { kind: "nothingToExport"; exportability: Exclude<SessionExportability, "exportable"> }
  /** The export of this session runs. */
  | { kind: "running"; outputRun: OutputRun }
  /** The originals check found something, the export failed, or it was cancelled. */
  | { kind: "stopped"; sessionOutputOutcome: LastingSessionOutputOutcome }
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
      writtenOutcome: Extract<SessionOutputOutcome, { kind: "written" }> | null;
    };

/** Whether the last export differs from the session and the defaults, or lost files. */
const isStale = (lastExport: LastSessionExport) =>
  lastExport.changeReasons.length > 0 || lastExport.missingFileNames.length > 0;

/**
 * Chooses the state of the room.
 *
 * @param sessionId The session the room shows; an export of another session leaves the room in its usual state.
 * @param outputRun The export that runs, of whichever session or of all; `null`: none.
 * @param sessionOutputOutcome How the session's last export ended; `null`: nothing left to say.
 */
export function getOutputRoomState(
  sessionId: string,
  sessionOutputOverview: SessionOutputOverview,
  outputRun: OutputRun | null,
  sessionOutputOutcome: SessionOutputOutcome | null,
): OutputRoomState {
  const { exportability, lastExport } = sessionOutputOverview;
  // First of all: whatever happens to the session meanwhile, its running export must stay in sight and be cancellable.
  if (outputRun?.sessionId === sessionId) return { kind: "running", outputRun };
  if (exportability !== "exportable") return { kind: "nothingToExport", exportability };
  if (sessionOutputOutcome && sessionOutputOutcome.kind !== "written") return { kind: "stopped", sessionOutputOutcome };
  if (!lastExport) return { kind: "neverExported" };
  if (isStale(lastExport)) return { kind: "stale", lastExport };
  return { kind: "current", lastExport, writtenOutcome: sessionOutputOutcome };
}

/**
 * Whether only text changed since the last export: the montage ID differs in its third block alone, so the montage
 * video stays in the folder (design `ordner-nur-text`).
 */
export function isOnlyTextChanged(lastExport: LastSessionExport): boolean {
  return lastExport.montageIdChange.textBlock && !lastExport.montageIdChange.videoBlocks;
}
