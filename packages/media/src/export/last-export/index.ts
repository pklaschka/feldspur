/** Door of `last-export`: what the next export compares with, whether the last one is still current and which of its files may stay. */
export {
  canKeepFile,
  getFileStampText,
  getKeepableFiles,
  getSizeBytesFromStamp,
  isFileChangedSince,
  isFileUntouched,
  type KeepableFiles,
  MISSING_FILE_STAMP,
  type VouchedFileStamps,
} from "./export-keep.ts";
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
