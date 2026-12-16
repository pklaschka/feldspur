/**
 * Transcript (= „Mitschrift“): create, change, delete lines for audio and video sources. Called from `ipc/review.ts`
 * (channels `transcript:…`), operated in the room “Transkription” (`src/renderer/rooms/transcription/`, built in stage 6
 * of #251).
 *
 * A line is attached to a point in the recording (ms from the start of the file), never to a time of day: the time of
 * day only follows from the source's position and moves along when the sync changes.
 */
import type { ProjectStore, TranscriptLine } from "@feldspur/core";
import type { TranscriptImportMode, TranscriptPatch } from "../shared/api.ts";
import { createBugError, defineErrors, type ErrorsOf, state } from "@feldspur/core/errors";

const E = defineErrors("main/transcript", {
  notAv: state<{ label: string }>(),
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

/** New line at a point in the recording; speaker and text without surrounding whitespace. */
export function addLine(
  store: ProjectStore,
  sourceId: string,
  line: { atMediaMs: number; speaker: string; text: string },
): TranscriptLine {
  const source = store.getSource(sourceId);
  if (!AUDIO_VIDEO_KINDS.has(source.kind)) throw E.notAv({ label: source.label });
  return store.addTranscriptLine({
    sourceId,
    atMediaMs: clampAt(store, sourceId, line.atMediaMs),
    speaker: line.speaker.trim(),
    text: line.text.trim(),
  });
}

/** Returns the session id. */
export function updateLine(store: ProjectStore, lineId: string, patch: TranscriptPatch): string {
  const line = store.getTranscriptLine(lineId);
  const next: Partial<TranscriptLine> = {};
  if (patch.atMediaMs !== undefined) next.atMediaMs = clampAt(store, line.sourceId, patch.atMediaMs);
  if (patch.speaker !== undefined) next.speaker = patch.speaker.trim();
  if (patch.text !== undefined) next.text = patch.text.trim();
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
 * Attach a finished transcript (e.g. from Whisper) to a recording. "replace" deletes the existing transcript of this
 * recording. Lines beyond the end of the recording are discarded.
 */
export function importLines(
  store: ProjectStore,
  sourceId: string,
  lines: { atMediaMs: number; speaker: string; text: string }[],
  mode: TranscriptImportMode,
): { sessionId: string; count: number; dropped: number } {
  const source = store.getSource(sourceId);
  if (!AUDIO_VIDEO_KINDS.has(source.kind)) throw E.notAv({ label: source.label });
  const max = source.durationMs ?? Number.MAX_SAFE_INTEGER;
  const keep = lines.filter((line) => line.atMediaMs <= max + 1000);
  store.transaction(() => {
    if (mode === "replace")
      for (const line of store.listTranscript(source.sessionId))
        if (line.sourceId === sourceId) store.deleteTranscriptLine(line.id);
    for (const keptLine of keep) addLine(store, sourceId, keptLine);
  });
  return { sessionId: source.sessionId, count: keep.length, dropped: lines.length - keep.length };
}
