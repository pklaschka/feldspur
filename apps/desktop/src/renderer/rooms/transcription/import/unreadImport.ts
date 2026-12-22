/**
 * The mark “importiert, noch nicht gelesen” on transcript lines, computed without React: which lines carry it and which
 * of them comes next. Tested in `apps/desktop/test/room-transcription-unread-import.test.tsx`.
 */
import type { TranscriptView } from "../../../../shared/api.ts";

/**
 * The unread imported line “Zur nächsten” leads to: the first one after the line being edited, and from the last one
 * round to the first.
 *
 * @param lines All lines of the recording in the order shown, read ones too.
 * @param editedLineId The line being edited; `null` for none, then the first unread line comes next.
 * @returns `null` when no other line than the edited one is unread.
 */
export function findNextUnreadImportLine(
  lines: readonly TranscriptView[],
  editedLineId: string | null,
): TranscriptView | null {
  const editedLineIndex = lines.findIndex((line) => line.id === editedLineId);
  const linesFromNext = [...lines.slice(editedLineIndex + 1), ...lines.slice(0, Math.max(0, editedLineIndex))];
  return linesFromNext.find((line) => line.isUnreadImport) ?? null;
}
