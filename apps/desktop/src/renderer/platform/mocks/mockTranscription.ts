/**
 * MOCK FUNCTIONS ONLY, FOR TESTS AND THE STATE GALLERY. NOTHING HERE RUNS IN THE REAL APP, SO IT NEED NOT BE REVIEWED.
 *
 * Stand-ins for the calls of the room “Transkription” that split, import and mark, for tests and the state gallery.
 * They answer with the session as it is after the change, so a case shows the result without a main process. The rules
 * of the main process (`apps/desktop/src/main/session/recording-transcript.ts`) are not repeated here: nothing fails, nothing is trimmed.
 */
import { toMilliseconds } from "@feldspur/core/time";
import type { SessionView, RecordingTranscriptImportPreview, TranscriptLineView } from "../../../shared/api/index.ts";
import type { Platform } from "../platform.ts";

/** The calls `createTranscriptionStandIns` answers. */
type TranscriptionStandIns = Pick<
  Platform,
  | "splitTranscriptLine"
  | "previewRecordingTranscriptImport"
  | "importRecordingTranscript"
  | "markTranscriptLinesRead"
  | "setDiaryEntryTranscribed"
>;

/** What the transcript file of the mockup (`text-import`) holds: 212 lines, no speakers. */
const RECORDING_TRANSCRIPT_IMPORT_PREVIEW: RecordingTranscriptImportPreview = {
  path: "/Aufnahmen/C0002_whisper.srt",
  fileName: "C0002_whisper.srt",
  format: "srt",
  transcriptLineCount: 212,
  droppedTranscriptLineCount: 0,
  untimedTranscriptLineCount: 0,
  firstAtMediaMs: toMilliseconds({ seconds: 4 }),
  lastAtMediaMs: toMilliseconds({ minutes: 18, seconds: 51 }),
  hasSpeakers: false,
};

/**
 * Builds the stand-ins on a session, to be spread into `createMockPlatform`:
 * `createMockPlatform({ ...createTranscriptionStandIns(getSession), … })`. Each call works on what the one before it
 * answered; the session of `getSession` itself stays as it is.
 *
 * @param getSession Delivers the session the first call starts from.
 */
export function createTranscriptionStandIns(getSession: () => Promise<SessionView>): TranscriptionStandIns {
  let currentSessionView: SessionView | null = null;
  let splitCount = 0;
  const changeSession = async (change: (sessionView: SessionView) => Partial<SessionView>): Promise<SessionView> => {
    const sessionView = currentSessionView ?? (await getSession());
    currentSessionView = { ...sessionView, ...change(sessionView) };
    return currentSessionView;
  };
  return {
    splitTranscriptLine: async (transcriptLineId, split) => {
      splitCount++;
      const secondTranscriptLineId = `split-line-${splitCount}`;
      const sessionView = await changeSession(({ transcriptLines }) => ({
        transcriptLines: sortTranscriptLines(
          transcriptLines.flatMap((transcriptLine) => {
            if (transcriptLine.id !== transcriptLineId) return [transcriptLine];
            const secondPlainDateTimeMs =
              transcriptLine.plainDateTimeMs === null
                ? null
                : transcriptLine.plainDateTimeMs + split.secondAtMediaMs - transcriptLine.atMediaMs;
            const secondTranscriptLine: TranscriptLineView = {
              ...transcriptLine,
              id: secondTranscriptLineId,
              atMediaMs: split.secondAtMediaMs,
              plainDateTimeMs: secondPlainDateTimeMs,
              text: split.secondText,
            };
            return [{ ...transcriptLine, text: split.firstText }, secondTranscriptLine];
          }),
        ),
      }));
      return { sessionView, secondTranscriptLineId };
    },
    previewRecordingTranscriptImport: async () => RECORDING_TRANSCRIPT_IMPORT_PREVIEW,
    importRecordingTranscript: async (sourceId, { importMode, speaker }) => {
      const sessionView = await changeSession((session) => ({
        transcriptLines: sortTranscriptLines([
          ...session.transcriptLines.filter(
            (transcriptLine) => importMode === "append" || transcriptLine.sourceId !== sourceId,
          ),
          ...createImportedTranscriptLines(session, sourceId, speaker),
        ]),
      }));
      const { transcriptLineCount, droppedTranscriptLineCount } = RECORDING_TRANSCRIPT_IMPORT_PREVIEW;
      return { sessionView, transcriptLineCount, droppedTranscriptLineCount };
    },
    markTranscriptLinesRead: (transcriptLineIds) =>
      changeSession(({ transcriptLines }) => ({
        transcriptLines: transcriptLines.map((transcriptLine) =>
          transcriptLineIds.includes(transcriptLine.id) ? { ...transcriptLine, isUnreadImport: false } : transcriptLine,
        ),
      })),
    setDiaryEntryTranscribed: (diaryEntryId, isTranscribed) =>
      changeSession(({ diaryEntries }) => ({
        diaryEntries: diaryEntries.map((diaryEntry) =>
          diaryEntry.id === diaryEntryId ? { ...diaryEntry, isTranscribed } : diaryEntry,
        ),
      })),
  };
}

/** The lines a stand-in import adds: as many as the preview says, evenly between its first and last point. */
function createImportedTranscriptLines(
  sessionView: SessionView,
  sourceId: string,
  speaker: string,
): TranscriptLineView[] {
  const { transcriptLineCount, firstAtMediaMs, lastAtMediaMs } = RECORDING_TRANSCRIPT_IMPORT_PREVIEW;
  const firstMediaMs = firstAtMediaMs ?? 0;
  const stepDurationMs = ((lastAtMediaMs ?? firstMediaMs) - firstMediaMs) / Math.max(1, transcriptLineCount - 1);
  const startPlainDateTimeMs =
    sessionView.sources.find((source) => source.id === sourceId)?.startPlainDateTimeMs ?? null;
  return Array.from({ length: transcriptLineCount }, (_, transcriptLineIndex) => {
    const atMediaMs = Math.round(firstMediaMs + transcriptLineIndex * stepDurationMs);
    return {
      id: `imported-line-${transcriptLineIndex + 1}`,
      sourceId,
      atMediaMs,
      plainDateTimeMs: startPlainDateTimeMs === null ? null : startPlainDateTimeMs + atMediaMs,
      speaker,
      text: `Importierte Zeile ${transcriptLineIndex + 1}`,
      isUnreadImport: true,
    };
  });
}

/** Lines as the main process sends them: per recording by their point in it. */
function sortTranscriptLines(transcriptLines: TranscriptLineView[]) {
  return transcriptLines.toSorted((a, b) => a.sourceId.localeCompare(b.sourceId) || a.atMediaMs - b.atMediaMs);
}
