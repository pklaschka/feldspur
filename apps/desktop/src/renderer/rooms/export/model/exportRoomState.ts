/**
 * The one state the room “Ausgabe” is in, from what the main process says: what the room shows of the session
 * (`SessionExportOverview`), the export that runs (`ExportRun`) and how the last one ended (`SessionExportOutcome`).
 * A pure function, so the order of the states can be tested without the room.
 */
import { isExportCurrent } from "@feldspur/media/export-files";
import type {
  ExportRun,
  LastSessionExport,
  SessionExportability,
  SessionExportOutcome,
  SessionExportOverview,
} from "../../../../shared/api/index.ts";

/**
 * The state of the room “Ausgabe” of a session, each with what its card shows. In the order they win over each other:
 * the running export, a session with nothing to export, an export that stopped (held, failed, cancelled), a
 * folder chosen for the next export only, then what the last export says (never exported, stale, current).
 */
export type ExportRoomState =
  /** Why, the exportability says. */
  | { roomStateKind: "nothingToExport"; exportability: Exclude<SessionExportability, "exportable"> }
  /** The export of this session runs. */
  | { roomStateKind: "running"; exportRun: ExportRun }
  /** The originals check found something, the export failed, or it was cancelled. */
  | { roomStateKind: "stopped"; sessionExportOutcome: StoppedSessionExportOutcome }
  /**
   * The next export goes into another folder this one time; it has not started yet. `hasEarlierExport`: an earlier export of
   * the session lies there already.
   */
  | { roomStateKind: "oneTime"; oneTimeExportFolder: string; hasEarlierExport: boolean }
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

/** How an export ended that was held, failed or was cancelled; the room shows it until the next one or until it is closed. */
type StoppedSessionExportOutcome = Exclude<SessionExportOutcome, { outcomeKind: "written" }>;

/**
 * Chooses the state of the room. Whether how the last export ended still says something about the folder the room is
 * about, the overview says (`outcomeMatch`): paths are not compared here.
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
  const { exportability, lastExport, lastExportElsewhere, oneTimeExportFolder, outcomeMatch } = sessionExportOverview;
  // First of all: whatever happens to the session meanwhile, its running export must stay in sight and be cancellable.
  if (exportRun?.sessionId === sessionId) return { roomStateKind: "running", exportRun };
  if (exportability !== "exportable") return { roomStateKind: "nothingToExport", exportability };
  // The overview and the outcome are answered separately: until both speak of the same export, the outcome waits.
  const matchedOutcome =
    outcomeMatch?.matchedOutcomeId === sessionExportOutcome?.outcomeId ? sessionExportOutcome : null;
  if (matchedOutcome && matchedOutcome.outcomeKind !== "written")
    return { roomStateKind: "stopped", sessionExportOutcome: matchedOutcome };
  if (oneTimeExportFolder !== null)
    return { roomStateKind: "oneTime", oneTimeExportFolder, hasEarlierExport: lastExport !== null };
  const isElsewhere = outcomeMatch?.matchedExport === "lastExportElsewhere";
  // An export into another folder this one time is shown right after it and while it matches.
  if (matchedOutcome && isElsewhere && lastExportElsewhere && isExportCurrent(lastExportElsewhere))
    return { roomStateKind: "current", lastExport: lastExportElsewhere, writtenOutcome: matchedOutcome, isElsewhere };
  if (!lastExport) return { roomStateKind: "neverExported" };
  if (!isExportCurrent(lastExport)) return { roomStateKind: "stale", lastExport };
  // An outcome about another folder says nothing about this one.
  const writtenOutcomeOfLastExport = isElsewhere ? null : matchedOutcome;
  return { roomStateKind: "current", lastExport, writtenOutcome: writtenOutcomeOfLastExport, isElsewhere: false };
}

/** The export a state of the room is about: what its card shows, otherwise the last one into the export folder. */
export function getShownExport(
  exportRoomState: ExportRoomState,
  { lastExport }: SessionExportOverview,
): LastSessionExport | null {
  return "lastExport" in exportRoomState ? exportRoomState.lastExport : lastExport;
}

/**
 * Whether only text changed since the last export: the montage ID differs in its third block alone, so the montage
 * video stays in the folder (design `ordner-nur-text`).
 */
export function isOnlyTextChanged(lastExport: LastSessionExport): boolean {
  return lastExport.montageIdChange.textBlock && !lastExport.montageIdChange.videoBlocks;
}
