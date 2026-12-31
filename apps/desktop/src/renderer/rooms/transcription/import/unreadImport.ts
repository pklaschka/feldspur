/**
 * The mark “importiert, noch nicht gelesen” on transcript lines, computed without React: which lines carry it and which
 * of them comes next. Tested in `apps/desktop/test/renderer/rooms/transcription/room-transcription-unread-import.test.tsx`.
 */
import type { TranscriptLineView } from "../../../../shared/api/index.ts";

/**
 * The unread imported line “Zur nächsten” leads to: the first one after the line being edited, and from the last one
 * round to the first.
 *
 * @param transcriptLines All lines of the recording in the order shown, read ones too.
 * @param editedTranscriptLineId The line being edited; `null` for none, then the first unread line comes next.
 * @returns `null` when no other line than the edited one is unread.
 */
export function findNextUnreadImportTranscriptLine(
  transcriptLines: readonly TranscriptLineView[],
  editedTranscriptLineId: string | null,
): TranscriptLineView | null {
  const editedTranscriptLineIndex = transcriptLines.findIndex(
    (transcriptLine) => transcriptLine.id === editedTranscriptLineId,
  );
  const transcriptLinesFromNext = [
    ...transcriptLines.slice(editedTranscriptLineIndex + 1),
    ...transcriptLines.slice(0, Math.max(0, editedTranscriptLineIndex)),
  ];
  return transcriptLinesFromNext.find((transcriptLine) => transcriptLine.isUnreadImport) ?? null;
}
