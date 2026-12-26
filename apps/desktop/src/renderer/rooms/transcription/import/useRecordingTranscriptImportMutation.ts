import { useLingui } from "@lingui/react/macro";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import type { SessionView, RecordingTranscriptImportInput, TranscriptLineView } from "../../../../shared/api.ts";
import { setPendingUndoMessageText, setSessionView, usePlatform } from "../../../platform/index.ts";
import { transcription } from "../store.ts";
import { getTranscriptLinesOfRecording } from "../recordingTranscript/transcriptLines.ts";
import { getImportUndoMessageText } from "./importTexts.ts";

/**
 * Imports a transcript file into a recording as one undo step. When it is done, the message with “Rückgängig” says
 * what became of the lines, and the first imported line is pointed out in the list.
 *
 * @param sessionView The session before the import.
 * @param onDone Called once the lines are there, with the id of the first imported line (`null` if none came).
 * @returns A mutation whose `mutate` takes mode, path and speaker, as `importRecordingTranscript` does.
 */
export function useRecordingTranscriptImportMutation(
  sessionView: SessionView,
  sourceId: string,
  onDone: (firstImportedTranscriptLineId: string | null) => void,
) {
  const { i18n } = useLingui();
  const platform = usePlatform();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: RecordingTranscriptImportInput) => platform.importRecordingTranscript(sourceId, input),
    onSuccess: ({ sessionView: nextSessionView, transcriptLineCount, droppedTranscriptLineCount }, { importMode }) => {
      const existingTranscriptLineCount = getTranscriptLinesOfRecording(sessionView.transcriptLines, sourceId).length;
      setPendingUndoMessageText(
        getImportUndoMessageText(
          importMode,
          { transcriptLineCount, droppedTranscriptLineCount, existingTranscriptLineCount },
          i18n,
        ),
      );
      setSessionView(queryClient, sessionView.session.id, nextSessionView);
      const firstImportedTranscriptLine = findFirstImportedTranscriptLine(nextSessionView, sessionView, sourceId);
      if (firstImportedTranscriptLine)
        transcription.send({
          type: "showHighlight",
          highlight: { kind: "transcriptLine", transcriptLineId: firstImportedTranscriptLine.id },
        });
      onDone(firstImportedTranscriptLine?.id ?? null);
    },
  });
}

/** The first line of a recording, in the order of time, that was not there before the import. */
function findFirstImportedTranscriptLine(
  sessionView: SessionView,
  previousSessionView: SessionView,
  sourceId: string,
): TranscriptLineView | null {
  const previousTranscriptLineIds = new Set(
    previousSessionView.transcriptLines.map((transcriptLine) => transcriptLine.id),
  );
  return (
    getTranscriptLinesOfRecording(sessionView.transcriptLines, sourceId).find(
      (transcriptLine) => !previousTranscriptLineIds.has(transcriptLine.id),
    ) ?? null
  );
}
