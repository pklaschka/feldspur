/** Door of `session-transcript` that everyone may use: what a session transcript consists of, and the word “Uhr” in its lines. */
export {
  CLOCK_WORD_ON_SCREEN,
  toContextDetailsWithClockWord,
  toLineTextWithClockWord,
  toTextWithClockWord,
} from "./clock-word.shared.ts";
export {
  formatEntryText,
  formatTimeMark,
  type ImageRef,
  type SessionTranscript,
  type SessionTranscriptContext,
  type SessionTranscriptEntry,
  type SessionTranscriptEntryOrigin,
  type SessionTranscriptHeader,
  type SessionTranscriptKind,
} from "./session-transcript-model.shared.ts";
