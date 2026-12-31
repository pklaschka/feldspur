/**
 * Transcript (= „Mitschrift“): create, change, split, delete and import lines for audio and video sources. Called from
 * `ipc/recording-transcript.ts` (channels `recording-transcript:…`), for the room “Transkription” (`src/renderer/rooms/transcription/`).
 *
 * A line is attached to a point in the recording (ms from the start of the file), never to a time of day: the time of
 * day only follows from the source's position and moves along when the sync changes.
 */
import { readFile } from "node:fs/promises";
import { basename } from "node:path";
import type { ProjectStore, Source, TranscriptLine } from "@feldspur/core";
import {
  createBugError,
  defineErrors,
  type ErrorsOf,
  defineInputError,
  defineOutsideError,
  defineStateError,
} from "@feldspur/core/errors";
import { toMilliseconds } from "@feldspur/core/time";
import { decodeRecordingTranscriptFile, type ImportedTranscriptLine, parseRecordingTranscript } from "@feldspur/media";
import type {
  RecordingTranscriptImportMode,
  RecordingTranscriptImportPreview,
  TranscriptLineSplit,
  TranscriptLinePatch,
} from "../../shared/api/index.ts";

/** A transcript file as `readRecordingTranscriptFile` returns it. */
interface RecordingTranscriptFile extends ReturnType<typeof parseRecordingTranscript> {
  path: string;
  /** Name of the file without its folder. */
  fileName: string;
}

const E = defineErrors("main/recording-transcript", {
  notAv: defineStateError<{ label: string }>(),
  splitOutsideTranscriptLine: defineInputError(),
  fileUnreadable: defineOutsideError<{ fileName: string }>(),
  noTranscriptLinesInside: defineInputError<{ label: string }>(),
});
/** Errors from this module; their texts live in `apps/desktop/src/renderer/errors/texts/`. */
export type RecordingTranscriptErrors = ErrorsOf<typeof E>;

const AUDIO_VIDEO_KINDS = new Set(["audio", "video"]);

/** How far after the end of the recording an imported line may begin; it then moves to the end. */
const IMPORT_END_TOLERANCE_DURATION_MS = toMilliseconds({ seconds: 1 });

/** New line at a point in the recording; speaker and text without surrounding whitespace. */
export function addTranscriptLine(
  store: ProjectStore,
  sourceId: string,
  transcriptLine: { atMediaMs: number; speaker: string; text: string },
): TranscriptLine {
  getRecording(store, sourceId);
  return store.addTranscriptLine({
    sourceId,
    atMediaMs: clampAt(store, sourceId, transcriptLine.atMediaMs),
    speaker: transcriptLine.speaker.trim(),
    text: transcriptLine.text.trim(),
  });
}

/**
 * Change a line; only the fields given. Whoever changes the text or the speaker of an imported line has read it; a
 * change of its time alone leaves the mark. Returns the session id.
 */
export function updateTranscriptLine(
  store: ProjectStore,
  transcriptLineId: string,
  patch: TranscriptLinePatch,
): string {
  const transcriptLine = store.getTranscriptLine(transcriptLineId);
  const next: Partial<TranscriptLine> = {};
  if (patch.atMediaMs !== undefined) next.atMediaMs = clampAt(store, transcriptLine.sourceId, patch.atMediaMs);
  if (patch.speaker !== undefined) next.speaker = patch.speaker.trim();
  if (patch.text !== undefined) next.text = patch.text.trim();
  if (
    (next.speaker ?? transcriptLine.speaker) !== transcriptLine.speaker ||
    (next.text ?? transcriptLine.text) !== transcriptLine.text
  )
    next.isUnreadImport = false;
  store.updateTranscriptLine(transcriptLineId, next);
  return store.getSource(transcriptLine.sourceId).sessionId;
}

/** Returns the session id. */
export function deleteTranscriptLine(store: ProjectStore, transcriptLineId: string): string {
  const transcriptLine = store.getTranscriptLine(transcriptLineId);
  store.deleteTranscriptLine(transcriptLineId);
  return store.getSource(transcriptLine.sourceId).sessionId;
}

/**
 * Split a line into two (= „Hier teilen“): the line keeps its point and the first text, a second line gets the other
 * text at `secondAtMediaMs`, with the same speaker and the same mark for unread imports. A second point that falls on
 * the first only by rounding moves on by 1 ms, except at the end of the recording: a line past the end would lie in no
 * episode and be missing from the export. There both keep the same point, and the first stays first (`listTranscriptLines`).
 *
 * @throws `splitOutsideTranscriptLine` if the second point does not lie after the first or one of the texts is empty.
 */
export function splitTranscriptLine(
  store: ProjectStore,
  transcriptLineId: string,
  split: TranscriptLineSplit,
): { sessionId: string; secondTranscriptLineId: string } {
  const transcriptLine = store.getTranscriptLine(transcriptLineId);
  const firstText = split.firstText.trim();
  const secondText = split.secondText.trim();
  const secondAtMediaMs = clampAt(store, transcriptLine.sourceId, split.secondAtMediaMs);
  if (secondAtMediaMs < transcriptLine.atMediaMs || !firstText || !secondText) throw E.splitOutsideTranscriptLine();
  return store.transaction(() => {
    store.updateTranscriptLine(transcriptLineId, { text: firstText });
    const secondTranscriptLine = store.addTranscriptLine({
      sourceId: transcriptLine.sourceId,
      atMediaMs: clampAt(store, transcriptLine.sourceId, Math.max(split.secondAtMediaMs, transcriptLine.atMediaMs + 1)),
      speaker: transcriptLine.speaker,
      text: secondText,
      isUnreadImport: transcriptLine.isUnreadImport,
    });
    return {
      sessionId: store.getSource(transcriptLine.sourceId).sessionId,
      secondTranscriptLineId: secondTranscriptLine.id,
    };
  });
}

/**
 * Reads a transcript file and splits it into lines, for the preview and the import alike.
 *
 * @throws `fileUnreadable` if the file is gone or cannot be read; the errors of `parseRecordingTranscript` for its content.
 */
export async function readRecordingTranscriptFile(path: string): Promise<RecordingTranscriptFile> {
  const fileName = basename(path);
  const bytes = await readFile(path).catch((thrown: unknown) => {
    throw E.fileUnreadable({ fileName }, { cause: thrown });
  });
  return { path, fileName, ...parseRecordingTranscript(decodeRecordingTranscriptFile(bytes), fileName) };
}

/** What importing a transcript file into a recording would bring; changes nothing. */
export function previewTranscriptLines(
  store: ProjectStore,
  sourceId: string,
  { path, fileName, format, transcriptLines, untimedTranscriptLineCount }: RecordingTranscriptFile,
): RecordingTranscriptImportPreview {
  const transcriptLinesInside = getTranscriptLinesInsideRecording(getRecording(store, sourceId), transcriptLines);
  return {
    path,
    fileName,
    format,
    transcriptLineCount: transcriptLinesInside.length,
    droppedTranscriptLineCount: transcriptLines.length - transcriptLinesInside.length,
    untimedTranscriptLineCount,
    firstAtMediaMs: transcriptLinesInside[0]?.atMediaMs ?? null,
    lastAtMediaMs: transcriptLinesInside.at(-1)?.atMediaMs ?? null,
    hasSpeakers: transcriptLinesInside.some((transcriptLine) => transcriptLine.speaker !== ""),
  };
}

/**
 * Attach the lines of a finished transcript (e.g. from Whisper) to a recording, each marked as not read yet. "replace"
 * deletes the existing lines of this recording. Lines beyond the end of the recording are left out.
 *
 * @param options.speaker Speaker for the lines whose speaker the file does not name; empty = none.
 * @throws `noTranscriptLinesInside` if no line lies inside the recording: the file can have changed since its preview,
 *   and replacing would then only delete.
 */
export function importTranscriptLines(
  store: ProjectStore,
  sourceId: string,
  transcriptLines: readonly ImportedTranscriptLine[],
  options: { importMode: RecordingTranscriptImportMode; speaker: string },
): { sessionId: string; transcriptLineCount: number; droppedTranscriptLineCount: number } {
  const recording = getRecording(store, sourceId);
  const transcriptLinesInside = getTranscriptLinesInsideRecording(recording, transcriptLines);
  if (!transcriptLinesInside.length) throw E.noTranscriptLinesInside({ label: recording.label });
  store.transaction(() => {
    if (options.importMode === "replace") store.deleteTranscriptLinesOfSource(sourceId);
    store.addTranscriptLines(
      transcriptLinesInside.map(({ atMediaMs, speaker, text }) => ({
        sourceId,
        atMediaMs,
        speaker: speaker || options.speaker.trim(),
        text,
        isUnreadImport: true,
      })),
    );
  });
  return {
    sessionId: recording.sessionId,
    transcriptLineCount: transcriptLinesInside.length,
    droppedTranscriptLineCount: transcriptLines.length - transcriptLinesInside.length,
  };
}

/**
 * Mark imported lines as read. Lines that are gone by now are passed over, since the UI collects the ids while
 * reading; if none is left, it fails like any call on a line that is gone. Work state, so it needs no undo step
 * (`WORK_STATE_COLUMNS` in `packages/core/src/db/history.ts`). Returns the session id.
 */
export function markTranscriptLinesRead(store: ProjectStore, transcriptLineIds: readonly string[]): string {
  const firstTranscriptLineId = transcriptLineIds[0];
  if (firstTranscriptLineId === undefined)
    throw createBugError("main/recording-transcript", "no lines to mark as read");
  const sourceId =
    store.markTranscriptLinesRead(transcriptLineIds)[0] ?? store.getTranscriptLine(firstTranscriptLineId).sourceId;
  return store.getSource(sourceId).sessionId;
}

/** Clamp a point to the length of the recording. */
function clampAt(store: ProjectStore, sourceId: string, atMediaMs: number): number {
  if (!Number.isFinite(atMediaMs))
    throw createBugError("main/recording-transcript", "point in the recording is not a finite number");
  const source = store.getSource(sourceId);
  const max = source.durationMs ?? Number.MAX_SAFE_INTEGER;
  return Math.min(Math.max(0, Math.round(atMediaMs)), max);
}

/** The recording with this id; fails for anything that is neither audio nor video. */
function getRecording(store: ProjectStore, sourceId: string): Source {
  const source = store.getSource(sourceId);
  if (!AUDIO_VIDEO_KINDS.has(source.sourceKind)) throw E.notAv({ label: source.label });
  return source;
}

/** The lines of a transcript file that lie inside the recording. */
function getTranscriptLinesInsideRecording(
  recording: Source,
  transcriptLines: readonly ImportedTranscriptLine[],
): ImportedTranscriptLine[] {
  const endMediaMs = recording.durationMs ?? Number.MAX_SAFE_INTEGER;
  return transcriptLines
    .filter((transcriptLine) => transcriptLine.atMediaMs <= endMediaMs + IMPORT_END_TOLERANCE_DURATION_MS)
    .map((transcriptLine) => ({ ...transcriptLine, atMediaMs: Math.min(transcriptLine.atMediaMs, endMediaMs) }));
}
