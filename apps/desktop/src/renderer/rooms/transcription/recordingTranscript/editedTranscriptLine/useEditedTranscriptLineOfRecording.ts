import { useEffect, useEffectEvent } from "react";
import type { TranscriptLineView } from "../../../../../shared/api/index.ts";
import { transcription } from "../../store.ts";
import {
  editTranscriptLine,
  setShownRecordingOfTranscriptLines,
  showTranscriptLineEditor,
} from "./transcriptLineEdit.ts";
import { findTranscriptLineWithRefusedEdit } from "./unsavedTranscriptLineEdits.ts";

/**
 * Keeps the room's note of which line is edited true to the open recording: leaving the recording stores and finishes
 * the edited line, and a line that is gone (deleted elsewhere, or by “Rückgängig”) is no longer edited. Otherwise Esc
 * would go on finishing a line nobody sees instead of playing. As the recording opens, a line whose text could not be
 * stored when it was left opens again with that text.
 */
export function useEditedTranscriptLineOfRecording(
  sourceId: string,
  transcriptLines: readonly TranscriptLineView[],
): void {
  // Syncs the edited line in the room's store with the lines the recording really has: a line that is gone (deleted,
  // undone) is no longer edited. Looked at only as the lines change, so a line that was just made (the second half of
  // a split) can be taken up before the list has it.
  useEffect(() => {
    const { editedTranscriptLineId } = transcription.get();
    if (
      editedTranscriptLineId !== null &&
      !transcriptLines.some((transcriptLine) => transcriptLine.id === editedTranscriptLineId)
    )
      showTranscriptLineEditor(null);
  }, [transcriptLines]);
  // Takes up the line whose text could not be stored, if there is one.
  const openTranscriptLineWithRefusedEdit = useEffectEvent(() => {
    const transcriptLine = findTranscriptLineWithRefusedEdit(transcriptLines);
    if (transcriptLine) editTranscriptLine(transcriptLine.id);
  });
  // Syncs the edited line in the room's store with the recording being opened and left: a text that could not be
  // stored comes back as it opens; as it is left, the edited line is stored and no longer edited.
  useEffect(() => {
    setShownRecordingOfTranscriptLines(sourceId);
    openTranscriptLineWithRefusedEdit();
    return () => {
      editTranscriptLine(null);
      setShownRecordingOfTranscriptLines(null);
    };
  }, [sourceId]);
}
