/** Door of `diary`: diary entries, margin notes and scan pages in the project file. */
export { setDiaryEntryTranscribed } from "./diary-transcribed.ts";
export {
  addDiaryEntryFrame,
  confirmDiaryEntryEnd,
  createDiaryEntry,
  createDiaryEntryWithoutScan,
  deleteDiaryEntry,
  type DiaryErrors,
  moveDiaryEntryFrame,
  patchDiaryEntry,
  removeDiaryEntryFrame,
  setDiaryEntryFrameDiaryPageNumber,
  setDiaryEntryKind,
} from "./diary.ts";
export { getLookbackDurationMs, getLookbackMinutes } from "./lookback.ts";
export { releaseMarginNotes } from "./margin-notes.ts";
export {
  type PageImagesErrors,
  setImageDescription,
  setMainImage,
  setPhotoStackMainImage,
  setSourceKind,
  setSourcesKind,
  stackPhotos,
} from "./page-images.ts";
export {
  continueScanPageNumbering,
  type ScanPagesErrors,
  setScanPageHasNoDiaryEntry,
  setScanPageNumbering,
  setScanPageRotation,
} from "./scan-pages.ts";
