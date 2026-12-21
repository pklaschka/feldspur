/**
 * Transcript (= „Mitschrift“): create, change, split, delete and import lines for audio and video sources. Called from
 * `ipc/transcript.ts` (channels `transcript:…`), for the room “Transkription” (`src/renderer/rooms/transcription/`).
 *
 * A line is attached to a point in the recording (ms from the start of the file), never to a time of day: the time of
 * day only follows from the source's position and moves along when the sync changes.
 */
import { readFile } from "node:fs/promises";
import { basename } from "node:path";
import type { ProjectStore, Source, TranscriptLine } from "@feldspur/core";
import { createBugError, defineErrors, type ErrorsOf, input, state } from "@feldspur/core/errors";
import { toMilliseconds } from "@feldspur/core/time";
import { type ImportedLine, parseTranscript } from "@feldspur/media";
import type {
  TranscriptImportMode,
  TranscriptImportPreview,
  TranscriptLineSplit,
  TranscriptPatch,
} from "../shared/api.ts";

const E = defineErrors("main/transcript", {
  notAv: state<{ label: string }>(),
  splitOutsideLine: input(),
});
/** Errors from this module; their texts live in `apps/desktop/src/renderer/errors/texts/`. */
export type TranscriptErrors = ErrorsOf<typeof E>;

const AUDIO_VIDEO_KINDS = new Set(["audio", "video"]);

/** Clamp a point to the length of the recording. */
function clampAt(store: ProjectStore, sourceId: string, atMediaMs: number): number {
  if (!Number.isFinite(atMediaMs))
    throw createBugError("main/transcript", "point in the recording is not a finite number");
  const source = store.getSource(sourceId);
  const max = source.durationMs ?? Number.MAX_SAFE_INTEGER;
  return Math.min(Math.max(0, Math.round(atMediaMs)), max);
}

/** The recording with this id; fails for anything that is neither audio nor video. */
function getRecording(store: ProjectStore, sourceId: string): Source {
  const source = store.getSource(sourceId);
  if (!AUDIO_VIDEO_KINDS.has(source.kind)) throw E.notAv({ label: source.label });
  return source;
}

/** New line at a point in the recording; speaker and text without surrounding whitespace. */
export function addLine(
  store: ProjectStore,
  sourceId: string,
  line: { atMediaMs: number; speaker: string; text: string; isUnreadImport?: boolean },
): TranscriptLine {
  getRecording(store, sourceId);
  return store.addTranscriptLine({
    sourceId,
    atMediaMs: clampAt(store, sourceId, line.atMediaMs),
    speaker: line.speaker.trim(),
    text: line.text.trim(),
    isUnreadImport: line.isUnreadImport ?? false,
  });
}

/**
 * Change a line; only the fields given. Whoever changes the text or the speaker of an imported line has read it; a
 * change of its time alone leaves the mark. Returns the session id.
 */
export function updateLine(store: ProjectStore, lineId: string, patch: TranscriptPatch): string {
  const line = store.getTranscriptLine(lineId);
  const next: Partial<TranscriptLine> = {};
  if (patch.atMediaMs !== undefined) next.atMediaMs = clampAt(store, line.sourceId, patch.atMediaMs);
  if (patch.speaker !== undefined) next.speaker = patch.speaker.trim();
  if (patch.text !== undefined) next.text = patch.text.trim();
  if ((next.speaker ?? line.speaker) !== line.speaker || (next.text ?? line.text) !== line.text)
    next.isUnreadImport = false;
  store.updateTranscriptLine(lineId, next);
  return store.getSource(line.sourceId).sessionId;
}

/** Returns the session id. */
export function deleteLine(store: ProjectStore, lineId: string): string {
  const line = store.getTranscriptLine(lineId);
  store.deleteTranscriptLine(lineId);
  return store.getSource(line.sourceId).sessionId;
}

/**
 * Split a line into two (= „Hier teilen“): the line keeps its point and the first text, a second line gets the other
 * text at `secondAtMediaMs`, with the same speaker and the same mark for unread imports. A second point that falls on
 * the first only by rounding moves on by 1 ms.
 *
 * @throws `splitOutsideLine` if the second point does not lie after the first or one of the texts is empty.
 */
export function splitLine(
  store: ProjectStore,
  lineId: string,
  split: TranscriptLineSplit,
): { sessionId: string; secondLineId: string } {
  const line = store.getTranscriptLine(lineId);
  const firstText = split.firstText.trim();
  const secondText = split.secondText.trim();
  const secondAtMediaMs = clampAt(store, line.sourceId, split.secondAtMediaMs);
  if (secondAtMediaMs < line.atMediaMs || !firstText || !secondText) throw E.splitOutsideLine();
  return store.transaction(() => {
    store.updateTranscriptLine(lineId, { text: firstText });
    const secondLine = store.addTranscriptLine({
      sourceId: line.sourceId,
      // Not clamped again: a line at the very end of the recording can be split too, 1 ms past the end.
      atMediaMs: Math.max(secondAtMediaMs, line.atMediaMs + 1),
      speaker: line.speaker,
      text: secondText,
      isUnreadImport: line.isUnreadImport,
    });
    return { sessionId: store.getSource(line.sourceId).sessionId, secondLineId: secondLine.id };
  });
}

/** Reads a transcript file and splits it into lines, for the preview and the import alike. */
export async function readTranscriptFile(path: string): Promise<TranscriptFile> {
  const fileName = basename(path);
  return { path, fileName, ...parseTranscript(await readFile(path, "utf8"), fileName) };
}

/** A transcript file as `readTranscriptFile` returns it. */
interface TranscriptFile extends ReturnType<typeof parseTranscript> {
  path: string;
  /** Name of the file without its folder. */
  fileName: string;
}

/** How far after the end of the recording an imported line may begin; it then moves to the end. */
const IMPORT_END_TOLERANCE_DURATION_MS = toMilliseconds({ seconds: 1 });

/** The lines of a transcript file that lie inside the recording. */
function getLinesInsideRecording(recording: Source, lines: readonly ImportedLine[]): ImportedLine[] {
  const endMediaMs = recording.durationMs ?? Number.MAX_SAFE_INTEGER;
  return lines
    .filter((line) => line.atMediaMs <= endMediaMs + IMPORT_END_TOLERANCE_DURATION_MS)
    .map((line) => ({ ...line, atMediaMs: Math.min(line.atMediaMs, endMediaMs) }));
}

/** What importing a transcript file into a recording would bring; changes nothing. */
export function previewLines(
  store: ProjectStore,
  sourceId: string,
  { path, fileName, format, lines }: TranscriptFile,
): TranscriptImportPreview {
  const linesInside = getLinesInsideRecording(getRecording(store, sourceId), lines);
  return {
    path,
    fileName,
    format,
    lineCount: linesInside.length,
    droppedLineCount: lines.length - linesInside.length,
    firstAtMediaMs: linesInside[0]?.atMediaMs ?? null,
    lastAtMediaMs: linesInside.at(-1)?.atMediaMs ?? null,
    hasSpeakers: linesInside.some((line) => line.speaker !== ""),
  };
}

/**
 * Attach the lines of a finished transcript (e.g. from Whisper) to a recording, each marked as not read yet. "replace"
 * deletes the existing lines of this recording. Lines beyond the end of the recording are left out.
 *
 * @param options.speaker Speaker for the lines whose speaker the file does not name; empty = none.
 */
export function importLines(
  store: ProjectStore,
  sourceId: string,
  lines: readonly ImportedLine[],
  options: { mode: TranscriptImportMode; speaker: string },
): { sessionId: string; count: number; dropped: number } {
  const recording = getRecording(store, sourceId);
  const linesInside = getLinesInsideRecording(recording, lines);
  store.transaction(() => {
    if (options.mode === "replace")
      for (const line of store.listTranscript(recording.sessionId))
        if (line.sourceId === sourceId) store.deleteTranscriptLine(line.id);
    for (const line of linesInside)
      addLine(store, sourceId, { ...line, speaker: line.speaker || options.speaker, isUnreadImport: true });
  });
  return { sessionId: recording.sessionId, count: linesInside.length, dropped: lines.length - linesInside.length };
}

/**
 * Mark imported lines as read. Lines that are gone by now are passed over, since the UI collects the ids while
 * reading; if none is left, it fails like any call on a line that is gone. Work state, so it needs no undo step
 * (`WORK_STATE_COLUMNS` in `packages/core/src/db/history.ts`). Returns the session id.
 */
export function markLinesRead(store: ProjectStore, lineIds: readonly string[]): string {
  const firstLineId = lineIds[0];
  if (firstLineId === undefined) throw createBugError("main/transcript", "no lines to mark as read");
  const sourceId = store.markTranscriptLinesRead(lineIds)[0] ?? store.getTranscriptLine(firstLineId).sourceId;
  return store.getSource(sourceId).sessionId;
}
