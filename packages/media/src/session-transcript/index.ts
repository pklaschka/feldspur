/** Door of `session-transcript`: the session transcript, from which documents, montage and viewer are made. */
export {
  CLOCK_WORD_ON_SCREEN,
  toContextDetailsWithClockWord,
  toLineTextWithClockWord,
  toTextWithClockWord,
} from "./clock-word.ts";
export { formatImageDescription, toImageRef } from "./image-description.ts";
export { getNoteText, isPlainText } from "./note-text.ts";
export {
  createSessionTranscript,
  formatEntryText,
  formatTimeMark,
  getSessionTranscriptOptions,
  type ImageRef,
  type SessionTranscript,
  type SessionTranscriptContext,
  type SessionTranscriptEntry,
  type SessionTranscriptEntryOrigin,
  type SessionTranscriptHeader,
  type SessionTranscriptKind,
  type SessionTranscriptOptions,
} from "./session-transcript.ts";
