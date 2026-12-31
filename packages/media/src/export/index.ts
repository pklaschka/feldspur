/** Door of `export`: planning, writing and checking an export. */
export {
  combineMaterial,
  COMPANION_LOG_START,
  type CompanionLogDetails,
  createSessionTranscriptDocx,
  type DocxOptions,
  F4_IMPORT_TEXT,
  filterSessionsWithExport,
  formatBasisText,
  formatCompanionLogCsv,
  formatExcelCsv,
  formatHms,
  formatMethodsHtml,
  formatMethodsMarkdown,
  formatMethodsPlainText,
  formatReadmeHtml,
  formatTableHtml,
  getDocumentVariables,
  getMaterialTable,
  getMethodsNumbers,
  getMethodsSummary,
  getOutputTable,
  hasSomethingToExport,
  METHODS_HANDBOOK_URL,
  type MethodsBasis,
  type MethodsMaterialRow,
  type MethodsNumbers,
  type MethodsSessionSummary,
  type MethodsTable,
  README_CSS,
  type ReadmeOptions,
  SESSION_TRANSCRIPT_CONTEXT_COLOR,
  SESSION_TRANSCRIPT_KIND_COLOR,
  SESSION_TRANSCRIPT_PLAIN_TIME_COLOR,
} from "./documents/index.ts";
export { requireExportFolder } from "./export-check.ts";
export type { MediaExportErrors } from "./export-errors.ts";
export {
  EXPORT_FILE_KINDS,
  EXPORT_FILE_NEXT_ACTIONS,
  EXPORT_FILE_STATES,
  EXPORT_SPACE_NEEDS,
  type ExportFileKind,
  type ExportFileNextAction,
  type ExportFileProgress,
  type ExportFileState,
  type ExportSpaceNeed,
  getExportFileKind,
  isExportCurrent,
  isExportFileInFolder,
  type PlannedExportFile,
} from "./export-files.ts";
export { getExportSessionIds } from "./export-identity.ts";
export { type ExportFolderState, getFileStampText, getSizeBytesFromStamp } from "./export-keep.ts";
export {
  EXPORT_FILE_KINDS_IN_WRITING_ORDER,
  FILE_NAME_BY_EXPORT_FILE_KIND,
  formatTitleForFileName,
  getBaseName,
  getProjectFileName,
  toSafeName,
} from "./export-names.ts";
export type { ExportOptions, ExportResult } from "./export-options.ts";
export {
  type ExportNames,
  type ExportPlanOptions,
  getExportNames,
  getLeftoverFileNames,
  isCopyInFolder,
  planExportFiles,
} from "./export-plan.ts";
export {
  createSessionTranscriptForExport,
  type FileChoiceSettings,
  getAudioMixSetting,
  getChosenExportFileKinds,
  getChosenMontageMode,
  getMontageFormat,
} from "./export-settings.ts";
export {
  CHANGED_FILE_DETAIL_COLUMNS,
  CHANGED_SESSION_PART_TABLE,
  type ChangedFileDetail,
  type ChangedSessionPart,
  compareExport,
  type ExportSettingChange,
  type ExportStatus,
  FINGERPRINT_VERSION,
  getExportFingerprint,
  getSettingChanges,
  type StaleExportReason,
} from "./export-state.ts";
export { EXPORT_STEPS, type ExportStep } from "./export-steps.ts";
export { writeViaPartFile } from "./export-write.ts";
export { exportSession } from "./export.ts";
export {
  ensureSpace,
  formatProjectDates,
  formatProjectReadmeHtml,
  getMontageVideoSpaceNeeds,
  isSameFile,
  PROJECT_README_MARK,
  type ProjectFolder,
  type ProjectFolderSession,
  removeOutdatedWorkFolders,
} from "./folder/index.ts";
export {
  copyOriginals,
  type CopyOriginalsOptions,
  type CopyResult,
  countOriginalsBytes,
  type FolderCheck,
  type OriginalCopy,
  ORIGINALS_FOLDER,
  type OriginalsCopyErrors,
  parseManifest,
  planOriginals,
  pruneOriginalsFolder,
  readChecksumsInFolder,
  verifyFolder,
} from "./originals-copy.ts";
export { createProjectRoCrateJson, createRoCrateJson, type RoCrateOptions } from "./ro-crate/index.ts";
export {
  createDiskFullError,
  ensureFolderWritable,
  ensureWritable,
  toFriendlyWriteError,
  toFriendlyWriteErrorIn,
  type WriteCheckErrors,
} from "./write-check.ts";
