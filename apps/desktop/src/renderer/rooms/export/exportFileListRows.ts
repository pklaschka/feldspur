/**
 * What each row of the list of files shows in a state of the room “Ausgabe”: a checkbox or a mark for how far the
 * file is, and what stands at the right (size, or what the next export does with it). Pure, from the room's state
 * and the session's overview; the texts are written by the rows.
 */
import { EXPORT_FILE_KINDS } from "@feldspur/media/export-files";
import type {
  ExportFileKind,
  ExportFileNextAction,
  ExportFileProgress,
  ExportFileState,
  PlannedExportFile,
} from "../../../shared/api.ts";
import type { ExportRoomState } from "./exportRoomState.ts";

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

/** One row of the list of files as a state of the room shows it. */
export interface ExportFileListRow {
  kind: ExportFileKind;
  /** Whether the defaults include the file. */
  isChosen: boolean;
  /** The mark in front of the row; `null`: a checkbox stands there, the row can be chosen. */
  exportFileProgressMark: ExportFileProgressMark | null;
  /** What the next export does with the file, where the row says so instead of a size; `null`: it shows the size. */
  announcedNextAction: Exclude<ExportFileNextAction, "none"> | null;
  /** Size in bytes for the right column; `null`: not known or not shown. */
  sizeBytes: number | null;
  /** Whether the row describes the outcome of a stopped export instead of the file's purpose. */
  describesOutcome: boolean;
}

/** The mark of a kind of file from the files an export reports; `null` if it reports none of that kind. */
function getExportFileProgressMark(
  exportFiles: readonly ExportFileProgress[],
  kind: ExportFileKind,
): ExportFileProgressMark | null {
  const marks = exportFiles
    .filter((exportFile) => exportFile.kind === kind)
    .map((exportFile) => MARK_BY_FILE_STATE[exportFile.state]);
  return MARK_RANK.find((mark) => marks.includes(mark)) ?? null;
}

/**
 * The size for the right column. The estimated size of the montage video is left out there: the video settings
 * say it (“ergibt etwa 2,1 GB”), and a video that is not chosen says what leaving it out saves.
 */
const getShownSizeBytes = ({ kind, sizeBytes, isSizeEstimated }: PlannedExportFile) =>
  kind === "montageVideo" && isSizeEstimated ? null : sizeBytes;

/** The rows while files can be chosen: before the first export, and while the last one is stale. */
function getChoiceRows(plannedExportFiles: readonly PlannedExportFile[], hasLastExport: boolean): ExportFileListRow[] {
  return plannedExportFiles.map((plannedExportFile) => {
    const { nextAction } = plannedExportFile;
    const announcedNextAction = hasLastExport && nextAction !== "none" ? nextAction : null;
    return {
      kind: plannedExportFile.kind,
      isChosen: plannedExportFile.isChosen,
      exportFileProgressMark: null,
      announcedNextAction,
      sizeBytes: announcedNextAction ? null : getShownSizeBytes(plannedExportFile),
      describesOutcome: false,
    };
  });
}

/**
 * The rows of a running or ended export: only the chosen files, each with its mark.
 *
 * @param exportFiles The files the export reports; `null` or empty before anything is written, then every file is
 *   still open.
 * @param describesOutcome Whether the export stopped and the rows say what became of each file.
 */
function getMarkedRows(
  plannedExportFiles: readonly PlannedExportFile[],
  exportFiles: readonly ExportFileProgress[] | null,
  describesOutcome: boolean,
): ExportFileListRow[] {
  return plannedExportFiles
    .filter((plannedExportFile) =>
      exportFiles?.length
        ? exportFiles.some((exportFile) => exportFile.kind === plannedExportFile.kind)
        : plannedExportFile.isChosen,
    )
    .map((plannedExportFile) => {
      const exportFileProgressMark =
        getExportFileProgressMark(exportFiles ?? [], plannedExportFile.kind) ?? "notYetWritten";
      const showsSize = describesOutcome
        ? exportFileProgressMark === "inFolder"
        : exportFileProgressMark !== "beingWritten";
      // What the export has just written counts; the plan still knows the file of the export before.
      const writtenSizeBytes = exportFiles?.find(({ kind }) => kind === plannedExportFile.kind)?.sizeBytes;
      return {
        kind: plannedExportFile.kind,
        isChosen: true,
        exportFileProgressMark,
        announcedNextAction: null,
        sizeBytes: showsSize ? (writtenSizeBytes ?? getShownSizeBytes(plannedExportFile)) : null,
        describesOutcome,
      };
    });
}

/** The rows of the list of files in a state of the room, in the order of `EXPORT_FILE_KINDS`. */
export function getExportFileListRows(
  exportRoomState: ExportRoomState,
  plannedExportFiles: readonly PlannedExportFile[],
): ExportFileListRow[] {
  const kinds = Object.keys(EXPORT_FILE_KINDS);
  const orderedFiles = plannedExportFiles.toSorted((a, b) => kinds.indexOf(a.kind) - kinds.indexOf(b.kind));
  switch (exportRoomState.kind) {
    case "running":
      return getMarkedRows(orderedFiles, exportRoomState.exportRun.exportProgress?.exportFiles ?? null, false);
    case "stopped": {
      const { sessionExportOutcome } = exportRoomState;
      // Held: nothing was written and nothing is decided; the list stays as it was, without choices to make.
      if (sessionExportOutcome.kind === "held") return getMarkedRows(orderedFiles, null, false);
      return getMarkedRows(orderedFiles, sessionExportOutcome.exportFiles, true);
    }
    case "current":
      return orderedFiles
        .filter((plannedExportFile) => plannedExportFile.isChosen)
        .map((plannedExportFile) => ({
          kind: plannedExportFile.kind,
          isChosen: true,
          exportFileProgressMark: "inFolder",
          announcedNextAction: null,
          sizeBytes: plannedExportFile.sizeBytes,
          describesOutcome: false,
        }));
    case "stale":
      return getChoiceRows(orderedFiles, true);
    case "neverExported":
    case "nothingToExport":
      return getChoiceRows(orderedFiles, false);
  }
}
