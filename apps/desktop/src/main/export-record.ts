/**
 * The record of a session's export into a folder in the project file (`ExportRecord`), kept while an export writes: from the
 * first file on it counts as incomplete, with every file it says what lies in the folder, and only the finished export
 * makes it complete. So neither a cancel nor an error nor a crash leaves a mixed folder as “aktuell” (current), and the
 * next export still knows what it may leave there.
 *
 * It cannot be undone and is not research data: stored outside the history in the project file.
 */
import type { ExportRecord, ExportSettings, ProjectStore } from "@feldspur/core";
import { getNowIso } from "@feldspur/core/time";
import { isSamePath, log, type getExportFingerprint, type ExportFolderState, type ExportResult } from "@feldspur/media";

/** What an export has fixed at its start; the record describes this state, whatever changes meanwhile. */
export interface ExportStart {
  sessionId: string;
  folder: string;
  exportSettings: ExportSettings;
  fingerprint: ReturnType<typeof getExportFingerprint>;
  montageId: string;
  montageDurationMs: number;
  /** The newest step of the change log this state holds (`ExportRecord`). */
  newestExportedStepNumber: number;
}

/** What a folder without an earlier export holds before the first file. */
const EMPTY_FOLDER_STATE: ExportFolderState = {
  files: [],
  reusableFileKeys: { montageVideo: null, documentVariables: null, companionLog: null },
  fileStamps: {},
};

/**
 * Keeps the record of one export up to date while it writes.
 *
 * An export into another folder than those before leaves their records alone: those folders are untouched and still what
 * they were (`getExportRecord` goes on naming the last finished one).
 */
export function createExportRecordSaver(store: ProjectStore, exportStart: ExportStart) {
  const { sessionId, folder, exportSettings, fingerprint, montageId, montageDurationMs, newestExportedStepNumber } =
    exportStart;
  const previousExport =
    store.listExportRecords(sessionId).find((exportRecord) => isSamePath(exportRecord.folder, folder)) ?? null;
  const saveRecord = (
    exportFolderState: ExportFolderState,
    rest: Pick<ExportRecord, "isIncomplete" | "tookDurationMs">,
  ) =>
    store.saveExportRecord({
      sessionId,
      exportedAt: getNowIso(),
      // As it was spelled the last time: one folder, one record.
      folder: previousExport?.folder ?? folder,
      durationMs: montageDurationMs,
      options: exportSettings,
      fingerprint,
      montageId,
      newestExportedStepNumber,
      ...rest,
      // Exactly these fields: a result of the exporter says more than belongs into the project file.
      files: exportFolderState.files,
      reusableFileKeys: exportFolderState.reusableFileKeys,
      fileStamps: exportFolderState.fileStamps,
    });
  const saveIncomplete = (exportFolderState: ExportFolderState) =>
    saveRecord(exportFolderState, { isIncomplete: true, tookDurationMs: null });
  return {
    /** The export before in the same folder, for the exporter: what may be kept, what has to go. */
    previousExport,
    /** The first file is about to change: from now on the folder holds an unfinished export. */
    noteWriting: () => saveIncomplete(previousExport ?? EMPTY_FOLDER_STATE),
    /** What lies in the folder now, from this export and the one before (`onFolderStateChange` of the exporter). */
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
