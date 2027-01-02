/** Door of `model`: what the room “Transkription” knows, as types and pure functions, without React or store. */
export {
  type DiaryTranscriptionNeighbours,
  findNextUntranscribedDiaryEntry,
  getDiaryEntryPlaceOnScan,
  getDiaryTranscriptionNeighbours,
  getDiaryTranscriptionOrder,
  getUntranscribedDiaryEntries,
  hasCountedDiaryEntry,
  isContextDiaryEntry,
  isContextTextWithoutScan,
  isEmptyContextText,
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
  splitTranscriptLineText,
  toOneParagraph,
} from "./transcriptLines.ts";
export type { NewTranscriptLineDraft, TranscriptionPlace, TranscriptionSearchMark } from "./transcriptionPlace.ts";
export { canShowAsPicture, isDescribableImage } from "./contextPicture.ts";
export {
  DIARY_ENTRY_TILE_STATES,
  type DiaryEntryDraft,
  type DiaryEntryTextMode,
  type DiaryEntryTile,
  type DiaryEntryTileState,
  type DraftTextField,
  findSearchHitInOtherEntryMode,
  getDiaryEntryPatch,
  getDiaryEntryTiles,
  getDiaryTranscriptionTally,
  getSavedDiaryEntryDraft,
  getSavedDiaryEntryState,
  getScanPageOfFurtherImage,
  getShownDiaryEntryMode,
  getTextBeginning,
  isInSessionTranscript,
  isSameDiaryEntryDraft,
  isSearchedPlaceBetterInTitle,
  isTranscribedAfterSaving,
  type SavedDiaryEntryState,
  type SearchHitInOtherEntryMode,
  TEXT_FIELD_BY_DIARY_ENTRY_MODE,
} from "./diary/index.ts";
export {
  type ContextMoveDirection,
  countRecordingsWithoutTranscriptLines,
  type DiaryListItem,
  filterRecordingListItems,
  findDiaryEntryToOpen,
  findMovedContextPosition,
  getDiaryListItems,
  getDroppedContextPosition,
  getHitTimeText,
  getPhotoSubjectListItems,
  getRecordingListItems,
  isSearching,
  MAX_SEARCH_HIT_COUNT,
  type PhotoSubjectListItem,
  type RecordingListItem,
  searchTranscription,
  type TranscriptionSearchHit,
} from "./list/index.ts";
export { findNextRecordingPoint, findRecordingPointAtPlainDateTimeMs } from "./minimapSeek.ts";
export {
  getMediaMsAtWaveformFraction,
  getWaveformMarks,
  getWaveformMarksInTiles,
  getWaveformTileIndices,
  getWaveformWindow,
  type WaveformMarks,
} from "./recording/index.ts";
export {
  canTogglePlayback,
  type RecordingPlayerSnapshot,
  type RecordingPlayerStatus,
} from "./recordingPlayerSnapshot.ts";
export {
  EMPTY_NEW_TRANSCRIPT_LINE_DRAFT,
  type ExternalTranscriptItem,
  getConcurrentRecordings,
  getExternalTranscriptItems,
  getNewTranscriptLine,
  getNewTranscriptLineAtMediaMs,
  getNewTranscriptLineDraftAfterTranscriptLine,
  getNewTranscriptLineDraftWithFailedTranscriptLine,
  getNewTranscriptLineDraftWithoutFailedTranscriptLine,
  getNewTranscriptLineDraftWithSpeakerReturned,
  getNewTranscriptLineDraftWithText,
  getSameMomentAtMediaMs,
  getTranscriptListItems,
  hasTextOfFailedTranscriptLine,
  type MovedSpeaker,
  type NewTranscriptLine,
  type TranscriptListItem,
} from "./recordingTranscript/index.ts";
export {
  getCurrentDraft,
  getSavedSourceNoteDraft,
  isSameSourceNoteDraft,
  type SourceNoteDraft,
  type SourceNoteEdit,
} from "./sourceNoteDraft.ts";
export {
  formatSourceNoteRange,
  getSourceNoteRangeWithEnd,
  getSourceNoteRangeWithStart,
  getSourceNotesOfRecording,
  type SourceNoteRange,
  WHOLE_FILE_RANGE,
} from "./sourceNoteRange.ts";
export {
  applyTranscriptionSettingsEvent,
  isRecordingListOrder,
  parseStoredSettings,
  PLAYBACK_RATES,
  RECORDING_LIST_ORDERS,
  type RecordingListOrder,
  type TranscriptionSettings,
  type TranscriptionSettingsEvent,
  WAVEFORM_WINDOW_DURATIONS_MS,
} from "./transcriptionSettings.ts";
export { findFirstImportedTranscriptLine, findNextUnreadImportTranscriptLine } from "./unreadImport.ts";
