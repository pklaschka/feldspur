/**
 * The parts of `FeldspurApi` (`bridge.ts`) for reviewing a session: the rooms “Transkription” (transcription) and
 * “Zeitachse” (timeline).
 */
import type { Peaks } from "@feldspur/core";
import type { SessionView } from "./session.ts";
import type {
  ContextDetails,
  DiaryPatch,
  PageNumberingInput,
  Region,
  SourceNoteInput,
  TranscriptImportMode,
  TranscriptPatch,
} from "./transcription.ts";
import type { EpisodeEdge } from "./timeline.ts";

/** Room “Transkription” (transcription): taking notes, diary, context, notes, import of finished transcripts. */
export interface TranscriptionApi {
  /** Set the margin note of a diary page ("10:12"); empty = remove. Creates an entry covering the whole page. */
  setDiaryNote(sourceId: string, notePlainTimeString: string): Promise<SessionView>;
  /** Set the page numbering of diary scans (several at once, e.g. when continuing the count). */
  setPageNumbering(items: PageNumberingInput[]): Promise<SessionView>;
  /** New diary entry with a frame; also returns the entry's id. */
  createDiaryEntry(sourceId: string, region: Region): Promise<{ sessionView: SessionView; entryId: string }>;
  /** Extend an entry by a frame, also on another page. */
  addDiaryRegion(entryId: string, sourceId: string, region: Region): Promise<SessionView>;
  /** Remove a frame; the last frame takes the entry with it. */
  removeDiaryRegion(entryId: string, index: number): Promise<SessionView>;
  /** Move or resize a frame (page and page number stay). */
  moveDiaryRegion(entryId: string, index: number, region: Region): Promise<SessionView>;
  /** Notebook page number on a frame; null = from the scan's numbering. */
  setDiaryRegionPage(entryId: string, index: number, pageNo: number | null): Promise<SessionView>;
  deleteDiaryEntry(entryId: string): Promise<SessionView>;
  patchDiaryEntry(entryId: string, patch: DiaryPatch): Promise<SessionView>;
  /** Treat as context (on) or back into the chronology; key = “source:…” or “entry:…”. */
  setContext(key: string, on: boolean): Promise<SessionView>;
  /** Title and “Entstanden” (created) of a context item. */
  setContextDetails(key: string, details: ContextDetails): Promise<SessionView>;
  /** Move a context item to position (1 … n). */
  moveContext(key: string, position: number): Promise<SessionView>;
  /** Sort context once by location. */
  sortContextByPage(sessionId: string): Promise<SessionView>;
  /** A diary entry's references to context items (replaces all). */
  setEntryRefs(entryId: string, refs: string[]): Promise<SessionView>;
  /** New context item as text without a scan; also returns its key. */
  createContextText(
    sessionId: string,
    input: { title: string; text: string },
  ): Promise<{ sessionView: SessionView; key: string }>;
  /**
   * Attach an automatic transcript (.srt, .vtt, .json, .tsv, e.g. Whisper) to a recording. Without path, the app asks
   * for the file. null = cancelled.
   */
  importTranscript(
    sourceId: string,
    options: { mode: TranscriptImportMode; path?: string },
  ): Promise<{ sessionView: SessionView; count: number; dropped: number } | null>;
  /** New transcript line; also returns the id. */
  addTranscriptLine(
    sourceId: string,
    line: { atMediaMs: number; speaker: string; text: string },
  ): Promise<{ sessionView: SessionView; lineId: string }>;
  updateTranscriptLine(lineId: string, patch: TranscriptPatch): Promise<SessionView>;
  deleteTranscriptLine(lineId: string): Promise<SessionView>;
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
   * Move one boundary (`edge`) of the episode whose boundary lies at `edgePlainDateTimeMs` to
   * `movedEdgePlainDateTimeMs`. Outward, Feldspur adds the stretch in the running recordings; inward, it removes it.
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
  /** Envelopes of the analysed audio tracks, four values per second (0–250, logarithmic). */
  getEnvelopes(sessionId: string): Promise<Record<string, { rate: number; loudnessValues: Uint8Array }>>;
}
