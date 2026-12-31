/** Door of `export`: planning, writing and checking an export. */
export {
  COMPANION_LOG_START,
  type CompanionLogDetails,
  createSessionTranscriptDocx,
  type DocxOptions,
  F4_IMPORT_TEXT,
  formatCompanionLogCsv,
  formatReadmeHtml,
  formatTableHtml,
  getDocumentVariables,
  getMethodsNumbers,
  type MethodsBasis,
  type MethodsMaterialRow,
  type MethodsSessionSummary,
  README_CSS,
  type ReadmeOptions,
  SESSION_TRANSCRIPT_CONTEXT_COLOR,
  SESSION_TRANSCRIPT_KIND_COLOR,
  SESSION_TRANSCRIPT_PLAIN_TIME_COLOR,
} from "./documents/index.ts";
export { getMethodsSummary } from "./methods-summary.ts";
export { requireExportFolder } from "./export-check.ts";
export type { MediaExportErrors } from "./export-errors.ts";
export { getExportSessionIds } from "./export-identity.ts";
export type { ExportFolderState } from "./export-folder-state.ts";
export { getFileStampText, getSizeBytesFromStamp } from "./last-export/index.ts";
export {
  EXPORT_FILE_KINDS_IN_WRITING_ORDER,
  FILE_NAME_BY_EXPORT_FILE_KIND,
  formatTitleForFileName,
  getBaseName,
  getProjectFileName,
  toSafeName,
} from "./export-names.ts";
export type { ExportOptions, ExportResult } from "./export-options.ts";
export { type ExportNames, getExportNames, getLeftoverFileNames, isCopyInFolder } from "./export-names.ts";
export { type ExportPlanOptions, planExportFiles } from "./export-plan.ts";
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
} from "./last-export/index.ts";
export { EXPORT_STEPS, type ExportStep } from "./export-steps.ts";
export { writeViaPartFile } from "./writing/index.ts";
export { exportSession } from "./export.ts";
export {
  ensureSpace,
  formatProjectDates,
  formatProjectReadmeHtml,
  getMontageVideoSpaceNeeds,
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
  type OriginalsCopyErrors,
  parseManifest,
  planOriginals,
  pruneOriginalsFolder,
  readChecksumsInFolder,
  verifyFolder,
} from "./writing/index.ts";
export { createProjectRoCrateJson, createRoCrateJson, type RoCrateOptions } from "./ro-crate/index.ts";
export {
  createDiskFullError,
  ensureFolderWritable,
  ensureWritable,
  toFriendlyWriteError,
  toFriendlyWriteErrorIn,
  type WriteCheckErrors,
} from "./writing/index.ts";
