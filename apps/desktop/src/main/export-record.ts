/**
 * The record of a session's last export in the project file (`ExportRecord`), kept while an export writes: from the
 * first file on it counts as incomplete, with every file it says what lies in the folder, and only the finished export
 * makes it complete. So neither a cancel nor an error nor a crash leaves a mixed folder as “aktuell” (current), and the
 * next export still knows what it may leave there.
 *
 * It cannot be undone and is not research data: stored outside the history in the project file.
 */
import { existsSync } from "node:fs";
import { join } from "node:path";
import type { ExportRecord, ExportSettings, ReusableFileKeys, ProjectStore } from "@feldspur/core";
import { getNowIso } from "@feldspur/core/time";
import {
  getExportFileKind,
  log,
  type exportFingerprint,
  type ExportFolderState,
  type ExportResult,
} from "@feldspur/media";
import { isSamePath } from "./export-folder.ts";

/** What an export has fixed at its start; the record describes this state, whatever changes meanwhile. */
export interface ExportStart {
  sessionId: string;
  dir: string;
  settings: ExportSettings;
  fingerprint: ReturnType<typeof exportFingerprint>;
  montageId: string;
  montageDurationMs: number;
}

/**
 * What lies in the folder: the files this export has written or left there, and those of the export before it that it
 * has not touched yet. An untouched file keeps its key and stamp; for a file of this export only what this export says
 * counts.
 */
function getFolderStateWithPreviousFiles(
  dir: string,
  exportFolderState: ExportFolderState,
  previousExport: ExportFolderState | null,
): ExportFolderState {
  if (!previousExport) return exportFolderState;
  const newFiles = new Set(exportFolderState.files);
  const untouchedFiles = previousExport.files.filter(
    (fileName) => !newFiles.has(fileName) && existsSync(join(dir, fileName)),
  );
  const newKinds = new Set(exportFolderState.files.map(getExportFileKind));
  const getKey = (kind: keyof ReusableFileKeys) =>
    newKinds.has(kind) ? exportFolderState.reusableFileKeys[kind] : previousExport.reusableFileKeys[kind];
  const untouchedStamps = Object.fromEntries(
    untouchedFiles.flatMap((fileName) => {
      const fileStamp = previousExport.fileStamps[fileName];
      return fileStamp === undefined ? [] : [[fileName, fileStamp]];
    }),
  );
  return {
    files: [...exportFolderState.files, ...untouchedFiles],
    reusableFileKeys: {
      montageVideo: getKey("montageVideo"),
      documentVariables: getKey("documentVariables"),
      companionLog: getKey("companionLog"),
    },
    fileStamps: { ...untouchedStamps, ...exportFolderState.fileStamps },
  };
}

/** Nothing written yet. */
const EMPTY_FOLDER_STATE: ExportFolderState = {
  files: [],
  reusableFileKeys: { montageVideo: null, documentVariables: null, companionLog: null },
  fileStamps: {},
};

/**
 * Keeps the record of one export up to date while it writes.
 *
 * As long as the export writes into another folder than the last one, the record of the last one stays: that folder is
 * untouched and still what it was. Only the finished export takes its place.
 */
export function createExportRecordSaver(store: ProjectStore, exportStart: ExportStart) {
  const { sessionId, dir, settings, fingerprint, montageId, montageDurationMs } = exportStart;
  const lastExport = store.getExportRecord(sessionId);
  const previousExport = lastExport && isSamePath(lastExport.dir, dir) ? lastExport : null;
  const keepsOtherFolder = lastExport !== null && previousExport === null;
  const saveRecord = (
    exportFolderState: ExportFolderState,
    rest: Pick<ExportRecord, "isIncomplete" | "tookDurationMs">,
  ) =>
    store.saveExportRecord({
      sessionId,
      exportedAt: getNowIso(),
      dir,
      durationMs: montageDurationMs,
      options: settings,
      fingerprint,
      montageId,
      ...rest,
      // Exactly these fields: a result of the exporter says more than belongs into the project file.
      files: exportFolderState.files,
      reusableFileKeys: exportFolderState.reusableFileKeys,
      fileStamps: exportFolderState.fileStamps,
    });
  const saveIncomplete = (exportFolderState: ExportFolderState) => {
    if (keepsOtherFolder) return;
    saveRecord(getFolderStateWithPreviousFiles(dir, exportFolderState, previousExport), {
      isIncomplete: true,
      tookDurationMs: null,
    });
  };
  return {
    /** The last export if it lies in the same folder, for the exporter: what may stay, what has to go. */
    previousExport,
    /** The first file is about to be written. */
    noteWriting: () => saveIncomplete(EMPTY_FOLDER_STATE),
    /** A file is completely written or stays. */
    noteFolderState: (exportFolderState: ExportFolderState) => {
      try {
        saveIncomplete(exportFolderState);
      } catch (error) {
        // The record already counts as incomplete; the worst that is lost is a file that need not be written next time.
        log("export", `state of the folder not saved: ${error instanceof Error ? error.message : String(error)}`);
      }
    },
    /** Everything is written. */
    saveFinished: (exportResult: ExportResult, tookDurationMs: number) =>
      saveRecord(exportResult, { isIncomplete: false, tookDurationMs }),
  };
}
