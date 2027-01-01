/**
 * What each row of the list of files shows in a state of the room “Ausgabe”: a checkbox or a mark for how far the
 * file is, and what is shown at the right (size, or what the next export does with it). Pure, from the room's state and
 * the session's overview; the texts are written by the rows.
 */
import { EXPORT_FILE_KINDS } from "@feldspur/media/export-files";
import type {
  ExportFileKind,
  ExportFileNextAction,
  ExportFileProgress,
  ExportFileState,
  LastSessionExport,
  PlannedExportFile,
} from "../../../../shared/api/index.ts";
import type { ExportRoomState } from "./exportRoomState.ts";

/** One row of the list of files as a state of the room shows it. */
export interface ExportFileListRow {
  exportFileKind: ExportFileKind;
  /** Whether the defaults include the file. */
  isChosen: boolean;
  /** A checkbox is shown in front of the row; otherwise, while an export runs, the mark. */
  isChoosable: boolean;
  /** How far the file of a running or stopped export is; `null`: no export has something to say about it. */
  exportFileProgressMark: ExportFileProgressMark | null;
  /** What the next export does with the file, where the row says so instead of a size; `null`: it shows the size. */
  announcedNextAction: Exclude<ExportFileNextAction, "none"> | null;
  /** Size in bytes for the right column; `null`: not known or not shown. */
  sizeBytes: number | null;
  /** Whether the row describes the outcome of a stopped export instead of the file's purpose. */
  describesOutcome: boolean;
}

/** How far a file of a running or ended export is, as the mark in front of its row shows it. */
const EXPORT_FILE_PROGRESS_MARKS = {
  /** ✓ In the folder: written, or left there because it still matches. */
  inFolder: true,
  /** ● Being written right now. */
  beingWritten: true,
  /** ○ Not written yet. */
  notYetWritten: true,
  /** ✗ The export ended while writing it, or could not write it. */
  failedToWrite: true,
} as const satisfies Record<string, true>;
/** A mark in front of a row (`EXPORT_FILE_PROGRESS_MARKS`). */
export type ExportFileProgressMark = keyof typeof EXPORT_FILE_PROGRESS_MARKS;

/** The mark of each state a file of an export can be in. */
const MARK_BY_FILE_STATE = {
  pending: "notYetWritten",
  active: "beingWritten",
  done: "inFolder",
  kept: "inFolder",
  failed: "failedToWrite",
} as const satisfies Record<ExportFileState, ExportFileProgressMark>;

/** Of several files of one kind the mark that says most: a failure before work in progress before what is open. */
const MARK_RANK: readonly ExportFileProgressMark[] = ["failedToWrite", "beingWritten", "notYetWritten", "inFolder"];

/** The rows of the list of files in a state of the room, in the order of `EXPORT_FILE_KINDS`. */
export function getExportFileListRows(
  exportRoomState: ExportRoomState,
  plannedExportFiles: readonly PlannedExportFile[],
): ExportFileListRow[] {
  const exportFileKinds = Object.keys(EXPORT_FILE_KINDS);
  const orderedFiles = plannedExportFiles.toSorted(
    (a, b) => exportFileKinds.indexOf(a.exportFileKind) - exportFileKinds.indexOf(b.exportFileKind),
  );
  switch (exportRoomState.roomStateKind) {
    case "running":
      return getRunningRows(orderedFiles, exportRoomState.exportRun.exportProgress?.exportFiles ?? null);
    case "stopped": {
      const { sessionExportOutcome } = exportRoomState;
      // Held: nothing was written, so there is nothing to say about the files.
      const exportFiles = sessionExportOutcome.outcomeKind === "held" ? [] : sessionExportOutcome.exportFiles;
      return getStoppedRows(orderedFiles, exportFiles);
    }
    case "current":
      return getCurrentRows(orderedFiles, exportRoomState.lastExport);
    case "stale":
      return getChoiceRows(orderedFiles, true);
    case "oneTime":
      return exportRoomState.hasEarlierExport ? getChoiceRows(orderedFiles, true) : getFirstExportRows(orderedFiles);
    case "neverExported":
      return getFirstExportRows(orderedFiles);
    case "nothingToExport":
      return getChoiceRows(orderedFiles, false);
  }
}

/** The rows of a running export: only its files, each with its mark; every one is open before anything is written. */
function getRunningRows(
  plannedExportFiles: readonly PlannedExportFile[],
  exportFiles: readonly ExportFileProgress[] | null,
): ExportFileListRow[] {
  return plannedExportFiles
    .filter((plannedExportFile) =>
      exportFiles?.length
        ? exportFiles.some((exportFile) => exportFile.exportFileKind === plannedExportFile.exportFileKind)
        : plannedExportFile.isChosen,
    )
    .map((plannedExportFile) => {
      const exportFileProgressMark =
        getExportFileProgressMark(exportFiles ?? [], plannedExportFile.exportFileKind) ?? "notYetWritten";
      // What the export has just written counts; the plan still knows the file of the export before.
      const writtenSizeBytes = exportFiles?.find(
        ({ exportFileKind }) => exportFileKind === plannedExportFile.exportFileKind,
      )?.sizeBytes;
      return {
        exportFileKind: plannedExportFile.exportFileKind,
        isChosen: true,
        isChoosable: false,
        exportFileProgressMark,
        announcedNextAction: null,
        sizeBytes:
          exportFileProgressMark === "beingWritten" ? null : (writtenSizeBytes ?? getShownSizeBytes(plannedExportFile)),
        describesOutcome: false,
      };
    });
}

/** The mark of a kind of file from the files an export reports; `null` if it reports none of that kind. */
function getExportFileProgressMark(
  exportFiles: readonly ExportFileProgress[],
  exportFileKind: ExportFileKind,
): ExportFileProgressMark | null {
  const marks = exportFiles
    .filter((exportFile) => exportFile.exportFileKind === exportFileKind)
    .map((exportFile) => MARK_BY_FILE_STATE[exportFile.state]);
  return MARK_RANK.find((mark) => marks.includes(mark)) ?? null;
}

/**
 * The size for the right column. The estimated size of the montage video is left out there: the video settings
 * say it (“ergibt etwa 2,1 GB”), and a video that is not chosen says what leaving it out saves.
 */
function getShownSizeBytes({ exportFileKind, sizeBytes, isSizeEstimated }: PlannedExportFile) {
  return exportFileKind === "montageVideo" && isSizeEstimated ? null : sizeBytes;
}

/**
 * The rows of a stopped export: every kind of file can be chosen for the next attempt, and those the export handled
 * say what became of them.
 */
function getStoppedRows(
  plannedExportFiles: readonly PlannedExportFile[],
  exportFiles: readonly ExportFileProgress[],
): ExportFileListRow[] {
  return getChoiceRows(plannedExportFiles, false).map((choiceRow, rowIndex) => {
    const { exportFileKind, nextAction, isChosen } = plannedExportFiles[rowIndex]!;
    const exportFileProgressMark = getExportFileProgressMark(exportFiles, exportFileKind);
    const isDeleted = nextAction === "remove";
    const isInFolder = exportFileProgressMark === "inFolder";
    const writtenSizeBytes = exportFiles.find((exportFile) => exportFile.exportFileKind === exportFileKind)?.sizeBytes;
    // That a file taken out of the choice was not written says nothing any more.
    const describesOutcome = exportFileProgressMark !== null && (isChosen || isInFolder);
    return {
      ...choiceRow,
      exportFileProgressMark,
      announcedNextAction: isDeleted ? "remove" : null,
      sizeBytes: isDeleted ? null : isInFolder ? (writtenSizeBytes ?? choiceRow.sizeBytes) : null,
      describesOutcome,
    };
  });
}

/**
 * The rows while files can be chosen, which is always but during an export.
 *
 * @param hasLastExport Whether there is an export in the folder the next one changes: then the rows say how.
 */
function getChoiceRows(plannedExportFiles: readonly PlannedExportFile[], hasLastExport: boolean): ExportFileListRow[] {
  return plannedExportFiles.map((plannedExportFile) => {
    const { nextAction } = plannedExportFile;
    const announcedNextAction = hasLastExport && nextAction !== "none" ? nextAction : null;
    return {
      exportFileKind: plannedExportFile.exportFileKind,
      isChosen: plannedExportFile.isChosen,
      isChoosable: true,
      exportFileProgressMark: null,
      announcedNextAction,
      sizeBytes: announcedNextAction ? null : getShownSizeBytes(plannedExportFile),
      describesOutcome: false,
    };
  });
}

/** The rows while the last export matches: what is in the folder with its size, and what could be added. */
function getCurrentRows(
  plannedExportFiles: readonly PlannedExportFile[],
  { sizeBytesByExportFileKind }: LastSessionExport,
): ExportFileListRow[] {
  return getChoiceRows(plannedExportFiles, false).map((choiceRow) =>
    choiceRow.isChosen
      ? { ...choiceRow, sizeBytes: sizeBytesByExportFileKind[choiceRow.exportFileKind] ?? null }
      : choiceRow,
  );
}

/**
 * The rows while the project knows of no export in the folder. Files of Feldspur may be there all the same, for example
 * from a copy of the project; the rows say which of them the export deletes; everything else is new to the folder.
 */
function getFirstExportRows(plannedExportFiles: readonly PlannedExportFile[]): ExportFileListRow[] {
  return getChoiceRows(plannedExportFiles, false).map((choiceRow, rowIndex) =>
    plannedExportFiles[rowIndex]!.nextAction === "remove"
      ? { ...choiceRow, announcedNextAction: "remove", sizeBytes: null }
      : choiceRow,
  );
}
