/**
 * The one state the room “Ausgabe” is in, from what the main process says: what the room shows of the session
 * (`SessionExportOverview`), the export that runs (`ExportRun`) and how the last one ended (`SessionExportOutcome`).
 * A pure function, so the order of the states can be tested without the room.
 */
import { isExportCurrent } from "@feldspur/media/export-files";
import type {
  LastSessionExport,
  ExportRun,
  SessionExportability,
  SessionExportOutcome,
  SessionExportOverview,
} from "../../../shared/api.ts";

/** The outcomes of an export the room keeps showing until the next one or until they are closed. */
export type LastingSessionExportOutcome = Exclude<SessionExportOutcome, { kind: "written" }>;

/**
 * The state of the room “Ausgabe” of a session, each with what its card shows. In the order they win over each other:
 * a session with nothing to export, the running export, an export that stopped (held, failed, cancelled), then what
 * the last export says (never exported, stale, current).
 */
export type ExportRoomState =
  /** Why, the exportability says. */
  | { kind: "nothingToExport"; exportability: Exclude<SessionExportability, "exportable"> }
  /** The export of this session runs. */
  | { kind: "running"; exportRun: ExportRun }
  /** The originals check found something, the export failed, or it was cancelled. */
  | { kind: "stopped"; sessionExportOutcome: LastingSessionExportOutcome }
  /** Nothing of the session lies in the export folder yet; another folder may hold an earlier export. */
  | { kind: "neverExported" }
  /** The last export no longer matches, or files of it are missing in the folder. */
  | { kind: "stale"; lastExport: LastSessionExport }
  /**
   * The last export matches (“Der Ordner steht.”); `writtenOutcome` is there directly after an export, for the row
   * “Originale geprüft”. `isElsewhere`: the export went into another folder than the export folder this one time.
   */
  | {
      kind: "current";
      lastExport: LastSessionExport;
      writtenOutcome: Extract<SessionExportOutcome, { kind: "written" }> | null;
      isElsewhere: boolean;
    };

/**
 * Whether a stopped export, and with it the next attempt, goes into the project's export folder, the one the room's plan
 * speaks of; false for one that went into another folder this one time.
 */
export const goesIntoExportDir = ({ targetExportDir, startDefaults }: LastingSessionExportOutcome): boolean =>
  targetExportDir === startDefaults.exportDir;

/**
 * How the session's last export ended, as long as that still says something: a new export folder is a new start, and
 * what became of an export into the one before is over.
 */
const getLastingOutcome = (sessionExportOutcome: SessionExportOutcome | null, exportDir: string | null) =>
  sessionExportOutcome?.startDefaults.exportDir === exportDir ? sessionExportOutcome : null;

/** An export into another folder this one time, right after it and while it matches; `null`: there is none. */
function findExportElsewhere(
  { lastExportElsewhere }: SessionExportOverview,
  writtenOutcome: Extract<SessionExportOutcome, { kind: "written" }> | null,
): LastSessionExport | null {
  if (!lastExportElsewhere || lastExportElsewhere.dir !== writtenOutcome?.dir) return null;
  return isExportCurrent(lastExportElsewhere) ? lastExportElsewhere : null;
}

/**
 * Chooses the state of the room.
 *
 * @param sessionId The session the room shows; an export of another session leaves the room in its usual state.
 * @param exportRun The export that runs, of whichever session or of all; `null`: none.
 * @param sessionExportOutcome How the session's last export ended; `null`: nothing left to say.
 * @param exportDir The project's export folder as the defaults say it now.
 */
export function getExportRoomState(
  sessionId: string,
  sessionExportOverview: SessionExportOverview,
  exportRun: ExportRun | null,
  sessionExportOutcome: SessionExportOutcome | null,
  exportDir: string | null,
): ExportRoomState {
  const { exportability, lastExport } = sessionExportOverview;
  // First of all: whatever happens to the session meanwhile, its running export must stay in sight and be cancellable.
  if (exportRun?.sessionId === sessionId) return { kind: "running", exportRun };
  if (exportability !== "exportable") return { kind: "nothingToExport", exportability };
  const lastingOutcome = getLastingOutcome(sessionExportOutcome, exportDir);
  if (lastingOutcome && lastingOutcome.kind !== "written")
    return { kind: "stopped", sessionExportOutcome: lastingOutcome };
  const exportElsewhere = findExportElsewhere(sessionExportOverview, lastingOutcome);
  if (exportElsewhere)
    return { kind: "current", lastExport: exportElsewhere, writtenOutcome: lastingOutcome, isElsewhere: true };
  if (!lastExport) return { kind: "neverExported" };
  if (!isExportCurrent(lastExport)) return { kind: "stale", lastExport };
  // An outcome about another folder says nothing about this one.
  const writtenOutcome = lastingOutcome?.dir === lastExport.dir ? lastingOutcome : null;
  return { kind: "current", lastExport, writtenOutcome, isElsewhere: false };
}

/** The export a state of the room is about: what its card shows, otherwise the last one into the export folder. */
export const getShownExport = (
  exportRoomState: ExportRoomState,
  { lastExport }: SessionExportOverview,
): LastSessionExport | null => ("lastExport" in exportRoomState ? exportRoomState.lastExport : lastExport);

/**
 * Whether only text changed since the last export: the montage ID differs in its third block alone, so the montage
 * video stays in the folder (design `ordner-nur-text`).
 */
export function isOnlyTextChanged(lastExport: LastSessionExport): boolean {
  return lastExport.montageIdChange.textBlock && !lastExport.montageIdChange.videoBlocks;
}
