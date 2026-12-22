/**
 * Edits of transcript lines the project does not hold (yet): on their way, or refused. Kept outside the components,
 * because a line is left before its change has come back, and by then the whole recording may be closed: what was typed
 * must not be lost, and a line taken up again must show it rather than its old text.
 */
import type { TranscriptLineView } from "../../../../shared/api.ts";
import { askBeforeLosingText } from "../../../platform/index.ts";
import { getTranscriptLinePatch } from "./transcriptLines.ts";

/** What was typed into the fields of a line that was left. */
export interface UnsavedTranscriptLineEdit {
  speaker: string;
  text: string;
  /** Why it could not be stored; `null` while it is on its way. */
  error: unknown;
}

const unsavedEditByTranscriptLineId = new Map<string, UnsavedTranscriptLineEdit>();
askBeforeLosingText(() => unsavedEditByTranscriptLineId.size > 0);

/** Keeps what was typed into a line until it is stored; takes the place of an earlier edit of the line. */
export function keepUnsavedTranscriptLineEdit(
  transcriptLineId: string,
  { speaker, text }: { speaker: string; text: string },
): UnsavedTranscriptLineEdit {
  const unsavedEdit = { speaker, text, error: null };
  unsavedEditByTranscriptLineId.set(transcriptLineId, unsavedEdit);
  return unsavedEdit;
}

/** The latest edit of a line that is not stored (yet); `null` when the project holds what was typed. */
export function findUnsavedTranscriptLineEdit(transcriptLineId: string): UnsavedTranscriptLineEdit | null {
  return unsavedEditByTranscriptLineId.get(transcriptLineId) ?? null;
}

/** The edit of a line is stored, or no longer wanted. */
export function forgetUnsavedTranscriptLineEdit(transcriptLineId: string): void {
  unsavedEditByTranscriptLineId.delete(transcriptLineId);
}

/**
 * The first of these lines whose last edit was refused, for opening it again. An edit the line shows by now (it was
 * stored with “Erneut versuchen”) is forgotten along the way.
 */
export function findTranscriptLineWithRefusedEdit(
  transcriptLines: readonly TranscriptLineView[],
): TranscriptLineView | null {
  for (const transcriptLine of transcriptLines) {
    const unsavedEdit = findUnsavedTranscriptLineEdit(transcriptLine.id);
    if (!unsavedEdit?.error) continue;
    if (getTranscriptLinePatch(transcriptLine, unsavedEdit)) return transcriptLine;
    forgetUnsavedTranscriptLineEdit(transcriptLine.id);
  }
  return null;
}
