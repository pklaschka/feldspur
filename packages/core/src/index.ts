/**
 * Entry point of `@feldspur/core`: data model, time resolution and project file, without UI and without FFmpeg.
 *
 * The main process (`apps/desktop/src/main/`) and `packages/media` (collecting, audio analysis, export) import from
 * here. The UI (renderer) only takes types from here: `db/` needs Node and SQLite. For computations it uses the
 * Node-free subpaths from `packages/core/package.json` (`@feldspur/core/time`, `/model`, `/resolve`, `/pages`,
 * `/level`, `/waveform`).
 */
export * from "./time.ts";
export * from "./model.ts";
export * from "./filename.ts";
export * from "./resolve.ts";
export {
  BACKUP_KEEP,
  type BackupInfo,
  type BackupKind,
  type ChangeEntry,
  type ChangeStep,
  checkProjectFile,
  copyProjectFile,
  FILE_FORMAT,
  formatFileStamp,
  getBackupFileName,
  getBackupFolder,
  getBackups,
  getComputerClockPlainDateTime,
  getNextBackupPath,
  History,
  type HistoryState,
  type OpenOptions,
  PROJECT_FILE_PROBLEMS,
  type ProjectFileCheck,
  type ProjectFileProblem,
  type ProjectFileProblemValues,
  ProjectStore,
  rotateBackups,
  SCHEMA_VERSION,
  type TouchedRow,
  vacuumInto,
} from "./db/index.ts";
export * from "./episodes.ts";
export * from "./montage.ts";
export * from "./waveform.ts";
export * from "./volume.ts";
export * from "./diary-page-labels.ts";
export * from "./open-work.ts";
export * from "./person-short.ts";
export * from "./reading-order.ts";
export * from "./round.ts";
