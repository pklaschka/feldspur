/** Door of `model`: what the room “Transkription” knows, as types and pure functions, without React or store. */
export {
  type DiaryTranscriptionNeighbours,
  getDiaryEntriesOfScan,
  getDiaryEntryPlaceOnScan,
  getDiaryTranscriptionNeighbours,
  getDiaryTranscriptionOrder,
  getUntranscribedDiaryEntries,
  isContextDiaryEntry,
  isContextTextWithoutScan,
  isTranscriptionWorkDone,
} from "./diaryTranscriptionOrder.ts";
export {
  findPhotoPlace,
  getPhotosOfSubject,
  getPhotoSubjectNeighbours,
  getPhotoSubjects,
  hasImageDescription,
  type PhotoPlace,
  type PhotoSubjectNeighbours,
} from "./photoSubjectOrder.ts";
export {
  findDefaultSubjectSearch,
  getContextLabel,
  getContextSubjectSearch,
  getRecordings,
  getSubjectSearch,
  getTranscriptionSubject,
  isOpenContext,
  type TranscriptionSubject,
  type TranscriptionSubjectSearch,
} from "./subject.ts";
export {
  findTranscriptLineAtPosition,
  formatTranscriptLineTime,
  getTranscriptLinePatch,
  getTranscriptLinesOfRecording,
  parseLeadingSpeaker,
  splitTranscriptLineText,
  toOneParagraph,
} from "./transcriptLines.ts";
export type { NewTranscriptLineDraft, TranscriptionPlace, TranscriptionSearchMark } from "./transcriptionPlace.ts";
