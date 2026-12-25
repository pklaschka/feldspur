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
type LastingSessionExportOutcome = Exclude<SessionExportOutcome, { outcomeKind: "written" }>;

/**
 * The state of the room “Ausgabe” of a session, each with what its card shows. In the order they win over each other:
 * a session with nothing to export, the running export, an export that stopped (held, failed, cancelled), a
 * folder chosen for the next export only, then what the last export says (never exported, stale, current).
 */
export type ExportRoomState =
  /** Why, the exportability says. */
  | { roomStateKind: "nothingToExport"; exportability: Exclude<SessionExportability, "exportable"> }
  /** The export of this session runs. */
  | { roomStateKind: "running"; exportRun: ExportRun }
  /** The originals check found something, the export failed, or it was cancelled. */
  | { roomStateKind: "stopped"; sessionExportOutcome: LastingSessionExportOutcome }
  /**
   * The next export goes into another folder this one time; it has not started yet. `holdsExport`: an earlier export of
   * the session lies there already.
   */
  | { roomStateKind: "oneTime"; oneTimeExportFolder: string; holdsExport: boolean }
  /** Nothing of the session lies in the export folder yet; another folder may hold an earlier export. */
  | { roomStateKind: "neverExported" }
  /** The last export no longer matches, or files of it are missing in the folder. */
  | { roomStateKind: "stale"; lastExport: LastSessionExport }
  /**
   * The last export matches (“Der Ordner steht.”); `writtenOutcome` is there directly after an export, for the row
   * “Originale geprüft”. `isElsewhere`: the export went into another folder than the export folder this one time.
   */
  | {
      roomStateKind: "current";
      lastExport: LastSessionExport;
      writtenOutcome: Extract<SessionExportOutcome, { outcomeKind: "written" }> | null;
      isElsewhere: boolean;
    };

/**
 * How the session's last export stopped, as long as the next one goes into the same folder: another folder is a new
 * start, whether chosen for good or for this one time.
 */
const findStoppedOutcome = (
  sessionExportOutcome: SessionExportOutcome | null,
  nextTargetExportFolder: string | null,
): LastingSessionExportOutcome | null =>
  sessionExportOutcome &&
  sessionExportOutcome.outcomeKind !== "written" &&
  sessionExportOutcome.targetExportFolder === nextTargetExportFolder
    ? sessionExportOutcome
    : null;

/** How the session's last export was written, as long as the project's export folder is the one it started with. */
const findWrittenOutcome = (sessionExportOutcome: SessionExportOutcome | null, exportFolder: string | null) =>
  sessionExportOutcome?.outcomeKind === "written" && sessionExportOutcome.startDefaults.exportFolder === exportFolder
    ? sessionExportOutcome
    : null;

/** An export into another folder this one time, right after it and while it matches; `null`: there is none. */
function findExportElsewhere(
  { lastExportElsewhere }: SessionExportOverview,
  writtenOutcome: Extract<SessionExportOutcome, { outcomeKind: "written" }> | null,
): LastSessionExport | null {
  if (!lastExportElsewhere || lastExportElsewhere.folder !== writtenOutcome?.folder) return null;
  return isExportCurrent(lastExportElsewhere) ? lastExportElsewhere : null;
}

/**
 * Chooses the state of the room.
 *
 * @param sessionId The session the room shows; an export of another session leaves the room in its usual state.
 * @param exportRun The export that runs, of whichever session or of all; `null`: none.
 * @param sessionExportOutcome How the session's last export ended; `null`: nothing left to say.
 * @param exportFolder The project's export folder as the defaults say it now.
 */
export function getExportRoomState(
  sessionId: string,
  sessionExportOverview: SessionExportOverview,
  exportRun: ExportRun | null,
  sessionExportOutcome: SessionExportOutcome | null,
  exportFolder: string | null,
): ExportRoomState {
  const { exportability, lastExport, oneTimeExportFolder } = sessionExportOverview;
  // First of all: whatever happens to the session meanwhile, its running export must stay in sight and be cancellable.
  if (exportRun?.sessionId === sessionId) return { roomStateKind: "running", exportRun };
  if (exportability !== "exportable") return { roomStateKind: "nothingToExport", exportability };
  const stoppedOutcome = findStoppedOutcome(sessionExportOutcome, oneTimeExportFolder ?? exportFolder);
  if (stoppedOutcome) return { roomStateKind: "stopped", sessionExportOutcome: stoppedOutcome };
  if (oneTimeExportFolder !== null)
    return { roomStateKind: "oneTime", oneTimeExportFolder, holdsExport: lastExport !== null };
  const lastWrittenOutcome = findWrittenOutcome(sessionExportOutcome, exportFolder);
  const exportElsewhere = findExportElsewhere(sessionExportOverview, lastWrittenOutcome);
  if (exportElsewhere)
    return {
      roomStateKind: "current",
      lastExport: exportElsewhere,
      writtenOutcome: lastWrittenOutcome,
      isElsewhere: true,
    };
  if (!lastExport) return { roomStateKind: "neverExported" };
  if (!isExportCurrent(lastExport)) return { roomStateKind: "stale", lastExport };
  // An outcome about another folder says nothing about this one.
  const writtenOutcome = lastWrittenOutcome?.folder === lastExport.folder ? lastWrittenOutcome : null;
  return { roomStateKind: "current", lastExport, writtenOutcome, isElsewhere: false };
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
