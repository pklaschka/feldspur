/** Door of `recordingTranscript`: the new transcript line, and what other tracks say at the same time. */
export {
  type ExternalTranscriptItem,
  getConcurrentRecordings,
  getExternalTranscriptItems,
  getSameMomentAtMediaMs,
  getTranscriptListItems,
  type TranscriptListItem,
} from "./externalTranscriptItems.ts";
export {
  EMPTY_NEW_TRANSCRIPT_LINE_DRAFT,
  getNewTranscriptLine,
  getNewTranscriptLineDraftAfterTranscriptLine,
  getNewTranscriptLineDraftWithFailedTranscriptLine,
  getNewTranscriptLineDraftWithoutFailedTranscriptLine,
  getNewTranscriptLineDraftWithSpeakerReturned,
  getNewTranscriptLineDraftWithText,
  hasTextOfFailedTranscriptLine,
  type MovedSpeaker,
  type NewTranscriptLine,
} from "./newTranscriptLineDraft.ts";
export { getNewTranscriptLineAtMediaMs } from "./newTranscriptLineTime.ts";
