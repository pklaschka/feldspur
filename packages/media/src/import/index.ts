/** Door of `import`: reading files in, with their type, times and checksums. */
export {
  classify,
  getExtension,
  getFilenameFamily,
  isIgnored,
  isShownInApp,
  isVideoCodecShownInApp,
} from "./classify.ts";
export {
  detectCreationTimeMeaning,
  END_STAMP_UNCERTAINTY_MS,
  findTimecodeOffset,
  formatOffset,
  groupByTimecode,
  isStampAtEndForDevice,
  parseTimecodeFrames,
  refineClipTimes,
} from "./clip-times.ts";
export {
  type EvidenceDraft,
  findCameraXmlStart,
  getEvidenceFromExif,
  getEvidenceFromFilename,
  getEvidenceFromMediaTags,
  isEvidenceUsefulFor,
  type ParsedStamp,
  parseStamp,
} from "./evidence.ts";
export { computeFileSha256, type HashOptions } from "./hash.ts";
export {
  applyImport,
  type ApplyImportOptions,
  type ApplyImportResult,
  applyReread,
  findFiles,
  guessDevice,
  IMPORT_WARNINGS,
  type ImportCandidate,
  type ImportErrors,
  type ImportWarningKind,
  inspectFile,
  isCameraZoneDifferent,
  isLocalStampLikely,
  reapplyStored,
  rereadChanges,
  rereadSource,
  ScanCache,
  type ScanOptions,
  scanPaths,
  type ScanProgress,
  type ScanTally,
  type SourceFileMetadata,
  tallyCandidates,
} from "./import.ts";
export {
  checkSources,
  type FileCheck,
  type FileStamp,
  type FileState,
  type FindOptions,
  findOriginals,
  type FindResult,
  getExportVerdict,
  getQuickFileCheck,
  HashCache,
  type Mismatch,
  NEEDS_RELINK,
  verifyOriginal,
  type VerifyResult,
} from "./integrity.ts";
export { formatShortOriginalPath } from "./original-path.ts";
export {
  getVideoPictureSize,
  type ImageExif,
  isRecordingWithSound,
  type MediaProbe,
  parseFrameRate,
  probeMedia,
  readImageExif,
} from "./probe.ts";
export {
  decodeRecordingTranscriptFile,
  type ImportedTranscriptLine,
  parseRecordingTranscript,
  RECORDING_TRANSCRIPT_EXTENSIONS,
  type RecordingTranscriptImportErrors,
  type RecordingTranscriptImportFormat,
} from "./recording-transcript-import.ts";
