/** Door of `diary`: draft, tiles, tally and search hits of a diary entry being transcribed. */
export {
  type DiaryEntryDraft,
  type DraftTextField,
  getDiaryEntryPatch,
  getSavedDiaryEntryDraft,
  getSavedDiaryEntryState,
  getShownDiaryEntryMode,
  isSameDiaryEntryDraft,
  isTranscribedAfterSaving,
  type SavedDiaryEntryState,
  TEXT_FIELD_BY_DIARY_ENTRY_MODE,
} from "./diaryEntryDraft.ts";
export {
  DIARY_ENTRY_TILE_STATES,
  type DiaryEntryTile,
  type DiaryEntryTileState,
  getDiaryEntryTiles,
  getTextBeginning,
} from "./diaryEntryTiles.ts";
export { getDiaryTranscriptionTally, isInSessionTranscript } from "./diaryTranscriptionTally.ts";
export { getScanPageOfFurtherImage } from "./scanPageOfFurtherImage.ts";
export {
  type DiaryEntryTextMode,
  findSearchHitInOtherEntryMode,
  isSearchedPlaceBetterInTitle,
  type SearchHitInOtherEntryMode,
} from "./searchHitInOtherEntryMode.ts";
