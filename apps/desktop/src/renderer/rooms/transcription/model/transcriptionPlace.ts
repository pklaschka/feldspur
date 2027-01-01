/** Where in the room “Transkription” one is, and what is kept of a line not yet written down. */

/** The line being written in the row at the bottom (“Eingabezeile”), kept so it survives leaving the recording. */
export interface NewTranscriptLineDraft {
  /** Speaker label (“B1”); stays for the next line. */
  speaker: string;
  text: string;
  /**
   * The time mark the line will get: the point heard at the first key press, in ms from the start of the file.
   * `null` while nothing is typed, so the time follows the playback.
   */
  atMediaMs: number | null;
}

/**
 * A place in the room a jump can lead to and a search can find words in: a transcript line (`transcriptLine`), a note
 * on the file (`sourceNote`), the description of an image (`imageDescription`), the texts of a diary entry
 * (`diaryEntry`), or title and text of a file kept as context (`context`). Pointed out (`highlight`), it is tinted for
 * a moment (`HIGHLIGHT_DURATION_MS`); a line also rolls to the middle of the list, a note gets the focus on its
 * checkbox.
 */
export type TranscriptionPlace =
  | { kind: "transcriptLine"; transcriptLineId: string }
  | { kind: "sourceNote"; sourceNoteId: string }
  | { kind: "imageDescription"; imageSourceId: string }
  | { kind: "diaryEntry"; diaryEntryId: string }
  | { kind: "context"; contextKey: string };

/** The words a search found, and where: they are marked there, or selected in a field, until the next key or press. */
export interface TranscriptionSearchMark {
  foundIn: TranscriptionPlace;
  /** What was typed into the search. */
  searchQuery: string;
}
