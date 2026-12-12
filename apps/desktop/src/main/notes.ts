/**
 * Create, change, delete work notes on files; for the whole file or for a point or stretch in it. Called from
 * `ipc/review.ts` (channels `note:…`), operated in `src/renderer/Notes.tsx`.
 */
import type { ProjectStore, SourceNote } from "@feldspur/core";
import type { SourceNoteInput } from "../shared/api.ts";
import { createBugError, defineErrors, type ErrorsOf, input } from "@feldspur/core/errors";

const E = defineErrors("main/notes", {
  noteEmpty: input(),
});
/** Errors from this module; their texts live in `apps/desktop/src/renderer/errors/texts/`. */
export type NotesErrors = ErrorsOf<typeof E>;

/** Clamp a point to the length of the recording; null stays null. */
function clampMs(max: number | null, ms: number | null | undefined): number | null {
  if (ms === null || ms === undefined) return null;
  if (!Number.isFinite(ms)) throw createBugError("main/notes", "point in the recording is not a finite number");
  return Math.min(Math.max(0, Math.round(ms)), max ?? Number.MAX_SAFE_INTEGER);
}

/** Order a stretch: end before start is swapped, end without start is not allowed. */
function orderRange(max: number | null, fromMs: number | null | undefined, toMs: number | null | undefined) {
  let from = clampMs(max, fromMs);
  let to = clampMs(max, toMs);
  if (from === null) to = null;
  if (from !== null && to !== null && to < from) [from, to] = [to, from];
  if (from !== null && to === from) to = null;
  return { fromMs: from, toMs: to };
}

/** Returns the session id. */
export function addNote(store: ProjectStore, sourceId: string, input: SourceNoteInput): string {
  const source = store.getSource(sourceId);
  const text = (input.text ?? "").trim();
  if (!text) throw E.noteEmpty();
  store.addSourceNote({
    sourceId,
    text,
    done: input.done ?? false,
    ...orderRange(source.durationMs, input.fromMs, input.toMs),
  });
  return source.sessionId;
}

/** Returns the session id. */
export function updateNote(store: ProjectStore, noteId: string, patch: SourceNoteInput): string {
  const note = store.getSourceNote(noteId);
  const source = store.getSource(note.sourceId);
  const next: Partial<SourceNote> = {};
  if (patch.fromMs !== undefined || patch.toMs !== undefined)
    Object.assign(
      next,
      orderRange(
        source.durationMs,
        patch.fromMs !== undefined ? patch.fromMs : note.fromMs,
        patch.toMs !== undefined ? patch.toMs : note.toMs,
      ),
    );
  if (patch.text !== undefined) {
    const text = patch.text.trim();
    if (!text) throw E.noteEmpty();
    next.text = text;
  }
  if (patch.done !== undefined) next.done = patch.done;
  store.updateSourceNote(noteId, next);
  return source.sessionId;
}

/** Returns the session id. */
export function deleteNote(store: ProjectStore, noteId: string): string {
  const note = store.getSourceNote(noteId);
  store.deleteSourceNote(noteId);
  return store.getSource(note.sourceId).sessionId;
}
