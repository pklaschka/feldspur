/**
 * Transcript (= „Mitschrift“): create, change, delete lines for audio and video sources. Called from `ipc/review.ts`
 * (channels `transcript:…`), operated in `src/renderer/Transcriber.tsx`.
 *
 * A line is attached to a point in the recording (ms from the start of the file), never to a time of day: the time of
 * day only follows from the source's position and moves along when the sync changes.
 */
import type { ProjectStore, TranscriptLine } from "@feldspur/core";
import type { TranscriptPatch } from "../shared/api.ts";
import { bug, defineErrors, type ErrorsOf, state } from "@feldspur/core/errors";

const E = defineErrors("main/transcript", {
  notAv: state<{ label: string }>(),
});
/** Errors from this module; their texts live in `apps/desktop/src/renderer/errors/texts/`. */
export type TranscriptErrors = ErrorsOf<typeof E>;

const AV = new Set(["audio", "video"]);

/** Clamp a point to the length of the recording. */
function clampAt(s: ProjectStore, sourceId: string, atMs: number): number {
  if (!Number.isFinite(atMs)) throw bug("main/transcript", "point in the recording is not a finite number");
  const src = s.getSource(sourceId);
  const max = src.durationMs ?? Number.MAX_SAFE_INTEGER;
  return Math.min(Math.max(0, Math.round(atMs)), max);
}

/** New line at a point in the recording; speaker and text without surrounding whitespace. */
export function addLine(
  s: ProjectStore,
  sourceId: string,
  line: { atMs: number; speaker: string; text: string },
): TranscriptLine {
  const src = s.getSource(sourceId);
  if (!AV.has(src.kind)) throw E.notAv({ label: src.label });
  return s.addTranscriptLine({
    sourceId,
    atMs: clampAt(s, sourceId, line.atMs),
    speaker: line.speaker.trim(),
    text: line.text.trim(),
  });
}

/** Returns the session id. */
export function updateLine(s: ProjectStore, lineId: string, patch: TranscriptPatch): string {
  const l = s.getTranscriptLine(lineId);
  const next: Partial<TranscriptLine> = {};
  if (patch.atMs !== undefined) next.atMs = clampAt(s, l.sourceId, patch.atMs);
  if (patch.speaker !== undefined) next.speaker = patch.speaker.trim();
  if (patch.text !== undefined) next.text = patch.text.trim();
  s.updateTranscriptLine(lineId, next);
  return s.getSource(l.sourceId).sessionId;
}

/** Returns the session id. */
export function deleteLine(s: ProjectStore, lineId: string): string {
  const l = s.getTranscriptLine(lineId);
  s.deleteTranscriptLine(lineId);
  return s.getSource(l.sourceId).sessionId;
}

/**
 * Attach a finished transcript (e.g. from Whisper) to a recording. "replace" deletes the existing transcript of this
 * recording. Lines beyond the end of the recording are discarded.
 */
export function importLines(
  s: ProjectStore,
  sourceId: string,
  lines: { atMs: number; speaker: string; text: string }[],
  mode: "append" | "replace",
): { sessionId: string; count: number; dropped: number } {
  const src = s.getSource(sourceId);
  if (!AV.has(src.kind)) throw E.notAv({ label: src.label });
  const max = src.durationMs ?? Number.MAX_SAFE_INTEGER;
  const keep = lines.filter((l) => l.atMs <= max + 1000);
  s.transaction(() => {
    if (mode === "replace")
      for (const l of s.listTranscript(src.sessionId)) if (l.sourceId === sourceId) s.deleteTranscriptLine(l.id);
    for (const l of keep) addLine(s, sourceId, l);
  });
  return { sessionId: src.sessionId, count: keep.length, dropped: lines.length - keep.length };
}
