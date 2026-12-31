/** Door of `db`: the project file with its store, history, backups and migrations. */
export {
  BACKUP_KEEP,
  type BackupInfo,
  type BackupKind,
  checkProjectFile,
  copyProjectFile,
  formatFileStamp,
  getBackupFileName,
  getBackupFolder,
  getBackups,
  getComputerClockPlainDateTime,
  getNextBackupPath,
  PROJECT_FILE_PROBLEMS,
  type ProjectFileCheck,
  type ProjectFileProblem,
  type ProjectFileProblemValues,
  rotateBackups,
  vacuumInto,
} from "./backup.ts";
export { type ChangeEntry, type ChangeStep, History, type HistoryState, type TouchedRow } from "./history.ts";
export type { SaveErrors } from "./save-failure.ts";
export { type DbErrors, FILE_FORMAT, type OpenOptions, ProjectStore, SCHEMA_VERSION } from "./store.ts";
