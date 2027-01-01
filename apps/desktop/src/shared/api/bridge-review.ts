/**
 * The parts of `FeldspurApi` (`bridge.ts`) for reviewing a session: the rooms “Transkription” (transcription) and
 * “Zeitachse” (timeline).
 */
import type { Peaks } from "@feldspur/core";
import type { SessionView } from "./session.ts";
import type {
  ContextDetails,
  DiaryEntryKind,
  DiaryEntryPatch,
  DiaryEntryFrame,
  ScanPageLabelInput,
  SourceNoteInput,
  RecordingTranscriptImportInput,
  RecordingTranscriptImportPreview,
  TranscriptLineSplit,
  TranscriptLinePatch,
} from "./transcription.ts";
import type { EpisodeEdge } from "./timeline.ts";

/** Room “Transkription” (transcription): taking notes, diary, context, notes, import of finished transcripts. */
export interface TranscriptionApi {
  /**
   * Set the numbering of a diary scan's pages (= „Seitenzählung … Übernehmen“), all in one step; pages not named keep
   * theirs. A range as label (“6–7”) makes its page a double page, a single number a single page.
   */
  setScanPageNumbering(sourceId: string, scanPageLabelInputs: ScanPageLabelInput[]): Promise<SessionView>;
  /**
   * Count on in the following scans of the same device (= „In den folgenden Scans weiterzählen“): each one's first
   * page gets the label after the last page of the scan before it.
   */
  continueScanPageNumbering(sourceId: string): Promise<SessionView>;
  /** Mark a scan page as without entry (= „Auf dieser Scanseite steht kein Eintrag“), or take that back. */
  setScanPageHasNoDiaryEntry(sourceId: string, scanPageIndex: number, hasNoDiaryEntry: boolean): Promise<SessionView>;
  /** Turn a scan page (= „Scan um 90° drehen“): 0, 90, 180 or 270 degrees clockwise; frames stay as stored. */
  setScanPageRotation(sourceId: string, scanPageIndex: number, rotationDegrees: number): Promise<SessionView>;
  /** New diary entry with a frame; also returns the entry's id. */
  createDiaryEntry(
    sourceId: string,
    frame: DiaryEntryFrame,
  ): Promise<{ sessionView: SessionView; diaryEntryId: string }>;
  /** New entry „Mit Uhrzeit“ without a frame (= „Eintrag ohne Scan“); also returns the entry's id. */
  createDiaryEntryWithoutScan(sessionId: string): Promise<{ sessionView: SessionView; diaryEntryId: string }>;
  /**
   * Change the kind of an entry (= „Art des Eintrags“) in one step. A margin note loses its noted-at time and belongs
   * to `marginNoteOfDiaryEntryId`, or without it to the nearest entry „Mit Uhrzeit“ (fails with
   * `main/diary.marginNoteNeedsDiaryEntry` if there is none). An entry that becomes context or a margin note lets go of
   * its own margin notes, which become entries „Mit Uhrzeit“ without a time.
   */
  setDiaryEntryKind(
    diaryEntryId: string,
    diaryEntryKind: DiaryEntryKind,
    marginNoteOfDiaryEntryId?: string,
  ): Promise<SessionView>;
  /** Answer the continuation question: true = „Nein, der Eintrag endet hier“, false = ask again. */
  confirmDiaryEntryEnd(diaryEntryId: string, isEndConfirmed: boolean): Promise<SessionView>;
  /** Extend an entry by a frame, also on another page. */
  addDiaryEntryFrame(diaryEntryId: string, sourceId: string, frame: DiaryEntryFrame): Promise<SessionView>;
  /** Remove a frame; the last frame takes the entry with it. */
  removeDiaryEntryFrame(diaryEntryId: string, index: number): Promise<SessionView>;
  /** Move or resize a frame (page and page number stay). */
  moveDiaryEntryFrame(diaryEntryId: string, index: number, frame: DiaryEntryFrame): Promise<SessionView>;
  /** Notebook page number on a frame; null = from the scan's numbering. */
  setDiaryEntryFrameDiaryPageNumber(
    diaryEntryId: string,
    index: number,
    diaryPageNumber: number | null,
  ): Promise<SessionView>;
  deleteDiaryEntry(diaryEntryId: string): Promise<SessionView>;
  patchDiaryEntry(diaryEntryId: string, patch: DiaryEntryPatch): Promise<SessionView>;
  /** Treat as context (on) or back into the chronology; key = “source:…” or “entry:…”. */
  setContext(key: string, on: boolean): Promise<SessionView>;
  /** Title and “Entstanden” (created) of a context item. */
  setContextDetails(key: string, details: ContextDetails): Promise<SessionView>;
  /** Move a context item to position (1 … n). */
  moveContext(key: string, contextPosition: number): Promise<SessionView>;
  /** Sort context once by location. */
  sortContextByPage(sessionId: string): Promise<SessionView>;
  /** A diary entry's references to context items (replaces all). */
  setDiaryEntryRefs(diaryEntryId: string, refs: string[]): Promise<SessionView>;
  /** New context item as text without a scan; also returns its key. */
  createContextText(
    sessionId: string,
    input: { title: string; text: string },
  ): Promise<{ sessionView: SessionView; key: string }>;
  /**
   * Say whether an entry counts as typed up (= „abgetippt“). `patchDiaryEntry` already sets it when the entry mode is
   * chosen or text is saved; this is for confirming an entry as it is, or taking that back.
   */
  setDiaryEntryTranscribed(diaryEntryId: string, isTranscribed: boolean): Promise<SessionView>;
  /**
   * Read a finished transcript (.srt, .vtt, .json, .tsv, e.g. Whisper) for a recording without importing anything.
   * Without `path`, the app asks for the file with the system's dialog. null = that dialog was cancelled.
   */
  previewRecordingTranscriptImport(sourceId: string, path?: string): Promise<RecordingTranscriptImportPreview | null>;
  /**
   * Attach a finished transcript to a recording, as one undo step. Every imported line is marked as not read yet.
   * `transcriptLineCount`: lines imported; `droppedTranscriptLineCount`: lines left out because they fall after the end
   * of the recording. Fails without changing anything if no line falls inside it
   * (`main/recording-transcript.noTranscriptLinesInside`).
   */
  importRecordingTranscript(
    sourceId: string,
    input: RecordingTranscriptImportInput,
  ): Promise<{ sessionView: SessionView; transcriptLineCount: number; droppedTranscriptLineCount: number }>;
  /** New transcript line; also returns the id. */
  addTranscriptLine(
    sourceId: string,
    transcriptLine: { atMediaMs: number; speaker: string; text: string },
  ): Promise<{ sessionView: SessionView; transcriptLineId: string }>;
  updateTranscriptLine(transcriptLineId: string, patch: TranscriptLinePatch): Promise<SessionView>;
  deleteTranscriptLine(transcriptLineId: string): Promise<SessionView>;
  /**
   * Split a line into two (= „Hier teilen“) in one undo step; both keep the speaker. Also returns the id of the second.
   * Fails with `main/recording-transcript.splitOutsideTranscriptLine` if the second begins before the first or a half
   * has no text.
   */
  splitTranscriptLine(
    transcriptLineId: string,
    split: TranscriptLineSplit,
  ): Promise<{ sessionView: SessionView; secondTranscriptLineId: string }>;
  /** Mark imported lines as read. Work state: no undo step, and undoing earlier steps leaves the marks alone. */
  markTranscriptLinesRead(transcriptLineIds: string[]): Promise<SessionView>;
  /** Create, change, delete a work note on a file or a point in it. */
  addSourceNote(sourceId: string, note: SourceNoteInput): Promise<SessionView>;
  updateSourceNote(noteId: string, patch: SourceNoteInput): Promise<SessionView>;
  deleteSourceNote(noteId: string): Promise<SessionView>;
  /**
   * Waveform peaks of a section of an audio or video source (ms from the start of the file). Decodes only the window;
   * up to about 2 min and 4000 bins this is quick.
   */
  getWaveformPeaks(sourceId: string, fromMediaMs: number, toMediaMs: number, buckets: number): Promise<Peaks>;
}

/** Room “Zeitachse” (timeline): episodes and envelopes. */
export interface TimelineApi {
  /**
   * Move one boundary (`edge`) of the episode whose boundary is at `edgePlainDateTimeMs` to `movedEdgePlainDateTimeMs`.
   * Outward, Feldspur adds the stretch in the running recordings; inward, it removes it.
   */
  moveEpisodeEdge(
    sessionId: string,
    edge: EpisodeEdge,
    edgePlainDateTimeMs: number,
    movedEdgePlainDateTimeMs: number,
  ): Promise<SessionView>;
  /** Short episode around a time of day (loud spot in the silence), from all recordings running there. */
  addEpisodeAround(sessionId: string, plainDateTimeMs: number): Promise<SessionView>;
  /** Discard all manual adjustments to the episodes. */
  resetEpisodes(sessionId: string): Promise<SessionView>;
  /** Envelopes of the analysed audio tracks, `TIMELINE_ENVELOPE_RATE` values per second (0–250, logarithmic). */
  getEnvelopes(sessionId: string): Promise<Record<string, { rate: number; loudnessValues: Uint8Array }>>;
  /**
   * The envelope of one recording as in `getEnvelopes`, read from the file itself for a sound track nobody analysed
   * yet. Takes some seconds for a long recording and stores nothing: the track does not count as analysed after it.
   */
  readEnvelope(sourceId: string): Promise<{ rate: number; loudnessValues: Uint8Array }>;
}

/** So many values per second the envelopes have that the UI gets of the audio tracks (`getEnvelopes`). */
export const TIMELINE_ENVELOPE_RATE = 4;
