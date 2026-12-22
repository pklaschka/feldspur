/**
 * Stand-ins for the calls of the room “Transkription” that split, import and mark, for tests and the state gallery.
 * They answer with the session as it is after the change, so a case shows the result without a main process. The rules
 * of the main process (`apps/desktop/src/main/transcript.ts`) are not repeated here: nothing fails, nothing is trimmed.
 */
import type { SessionView, TranscriptImportPreview, TranscriptView } from "../../shared/api.ts";
import type { Platform } from "./platform.ts";

/** The calls `createTranscriptionStandIns` answers. */
type TranscriptionStandIns = Pick<
  Platform,
  | "splitTranscriptLine"
  | "previewTranscriptImport"
  | "importTranscript"
  | "markTranscriptLinesRead"
  | "setDiaryEntryTranscribed"
>;

/** What the transcript file of the mockup (`text-import`) holds: 212 lines, no speakers. */
const TRANSCRIPT_IMPORT_PREVIEW: TranscriptImportPreview = {
  path: "/Aufnahmen/C0002_whisper.srt",
  fileName: "C0002_whisper.srt",
  format: "srt",
  lineCount: 212,
  droppedLineCount: 0,
  firstAtMediaMs: 4_000,
  lastAtMediaMs: 1_131_000,
  hasSpeakers: false,
};

/** The lines a stand-in import adds: as many as the preview says, evenly between its first and last point. */
function createImportedLines(sessionView: SessionView, sourceId: string, speaker: string): TranscriptView[] {
  const { lineCount, firstAtMediaMs, lastAtMediaMs } = TRANSCRIPT_IMPORT_PREVIEW;
  const firstMediaMs = firstAtMediaMs ?? 0;
  const stepDurationMs = ((lastAtMediaMs ?? firstMediaMs) - firstMediaMs) / Math.max(1, lineCount - 1);
  const startPlainDateTimeMs =
    sessionView.sources.find((source) => source.id === sourceId)?.startPlainDateTimeMs ?? null;
  return Array.from({ length: lineCount }, (_, lineIndex) => {
    const atMediaMs = Math.round(firstMediaMs + lineIndex * stepDurationMs);
    return {
      id: `imported-line-${lineIndex + 1}`,
      sourceId,
      atMediaMs,
      plainDateTimeMs: startPlainDateTimeMs === null ? null : startPlainDateTimeMs + atMediaMs,
      speaker,
      text: `Importierte Zeile ${lineIndex + 1}`,
      isUnreadImport: true,
    };
  });
}

/** Lines as the main process sends them: per recording by their point in it. */
const sortLines = (lines: TranscriptView[]) =>
  lines.toSorted((a, b) => a.sourceId.localeCompare(b.sourceId) || a.atMediaMs - b.atMediaMs);

/**
 * Builds the stand-ins on a session, to be spread into `createFakePlatform`:
 * `createFakePlatform({ ...createTranscriptionStandIns(getSession), … })`. Each call works on what the one before it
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
    splitTranscriptLine: async (lineId, split) => {
      splitCount++;
      const secondLineId = `split-line-${splitCount}`;
      const sessionView = await changeSession(({ transcript }) => ({
        transcript: sortLines(
          transcript.flatMap((line) => {
            if (line.id !== lineId) return [line];
            const secondPlainDateTimeMs =
              line.plainDateTimeMs === null ? null : line.plainDateTimeMs + split.secondAtMediaMs - line.atMediaMs;
            const secondLine: TranscriptView = {
              ...line,
              id: secondLineId,
              atMediaMs: split.secondAtMediaMs,
              plainDateTimeMs: secondPlainDateTimeMs,
              text: split.secondText,
            };
            return [{ ...line, text: split.firstText }, secondLine];
          }),
        ),
      }));
      return { sessionView, secondLineId };
    },
    previewTranscriptImport: async () => TRANSCRIPT_IMPORT_PREVIEW,
    importTranscript: async (sourceId, { mode, speaker }) => {
      const sessionView = await changeSession((session) => ({
        transcript: sortLines([
          ...session.transcript.filter((line) => mode === "append" || line.sourceId !== sourceId),
          ...createImportedLines(session, sourceId, speaker),
        ]),
      }));
      const { lineCount, droppedLineCount } = TRANSCRIPT_IMPORT_PREVIEW;
      return { sessionView, count: lineCount, dropped: droppedLineCount };
    },
    markTranscriptLinesRead: (lineIds) =>
      changeSession(({ transcript }) => ({
        transcript: transcript.map((line) => (lineIds.includes(line.id) ? { ...line, isUnreadImport: false } : line)),
      })),
    setDiaryEntryTranscribed: (diaryEntryId, isTranscribed) =>
      changeSession(({ diaryEntries }) => ({
        diaryEntries: diaryEntries.map((diaryEntry) =>
          diaryEntry.id === diaryEntryId ? { ...diaryEntry, isTranscribed } : diaryEntry,
        ),
      })),
  };
}
