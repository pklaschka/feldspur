import type { RefObject } from "react";
import type { TranscriptLineView } from "../../../../shared/api.ts";
import { useCommand } from "../../../commands/index.ts";
import { TRANSCRIPTION_COMMANDS } from "../commands.ts";
import { transcription } from "../store.ts";
import { editTranscriptLine, finishTranscriptLineEdit } from "./transcriptLineEdit.ts";
import { TRANSCRIPT_LINE_ROW_ATTRIBUTE } from "./TranscriptLineRow.tsx";

/**
 * Attaches “Vorige Zeile” and “Nächste Zeile” (Alt + ↑/↓) while the keyboard focus is in the transcript: from the row
 * for new lines up into the last line, from a line that is edited or has the focus to the one before or after, and
 * after the last one back into the row for new lines. Rows of other tracks are passed over: only the recording's own
 * lines are stepped through.
 */
export function useTranscriptLineStepping(
  transcriptRef: RefObject<HTMLElement | null>,
  transcriptLines: readonly TranscriptLineView[],
): void {
  const getCurrentTranscriptLineIndex = () => {
    const currentTranscriptLineId =
      transcription.get().editedTranscriptLineId ??
      document.activeElement
        ?.closest(`[${TRANSCRIPT_LINE_ROW_ATTRIBUTE}]`)
        ?.getAttribute(TRANSCRIPT_LINE_ROW_ATTRIBUTE);
    return transcriptLines.findIndex((transcriptLine) => transcriptLine.id === currentTranscriptLineId);
  };
  const isFocusInTranscript = () => transcriptRef.current?.contains(document.activeElement) === true;
  useCommand(TRANSCRIPTION_COMMANDS.showPreviousTranscriptLine, () => {
    if (!isFocusInTranscript()) return;
    const currentTranscriptLineIndex = getCurrentTranscriptLineIndex();
    const previousTranscriptLine =
      currentTranscriptLineIndex === -1 ? transcriptLines.at(-1) : transcriptLines[currentTranscriptLineIndex - 1];
    if (previousTranscriptLine) editTranscriptLine(previousTranscriptLine.id);
  });
  useCommand(TRANSCRIPTION_COMMANDS.showNextTranscriptLine, () => {
    if (!isFocusInTranscript()) return;
    const currentTranscriptLineIndex = getCurrentTranscriptLineIndex();
    if (currentTranscriptLineIndex === -1) return;
    const nextTranscriptLine = transcriptLines[currentTranscriptLineIndex + 1];
    if (nextTranscriptLine) editTranscriptLine(nextTranscriptLine.id);
    else finishTranscriptLineEdit();
  });
}
