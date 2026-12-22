import { useLingui } from "@lingui/react/macro";
import { useNavigate } from "@tanstack/react-router";
import type { SourceView } from "../../../../shared/api.ts";
import { useErrorToast } from "../../../errors/index.ts";
import { editTranscriptLine, reopenTranscriptLineEditor } from "./transcriptLineEdit.ts";

/**
 * Gives the function that says a line of a recording could not be stored while one is somewhere else: which recording,
 * why, and “Zur Zeile”, which leads back to what was typed. The message stays until it is closed.
 *
 * @param sessionId The session of the recording.
 * @param source The recording the line belongs to.
 * @param transcriptLineId The line whose change failed; `null` for a new line, whose text is back in the row for new
 *   lines.
 */
export function useUnsavedTranscriptLineToast(
  sessionId: string,
  source: Pick<SourceView, "id" | "label">,
  transcriptLineId: string | null,
): (error: unknown) => void {
  const { t } = useLingui();
  const navigate = useNavigate();
  const { id: sourceId, label: recordingLabel } = source;
  const showTranscriptLine = () => {
    if (transcriptLineId !== null) {
      if (reopenTranscriptLineEditor(sourceId, transcriptLineId)) return;
      // Another line of the same recording has changes in work: leaving it stores them, and the way is free.
      editTranscriptLine(null);
      if (reopenTranscriptLineEditor(sourceId, transcriptLineId)) return;
    }
    void navigate({
      to: "/session/$sessionId/$room",
      params: { sessionId, room: "transcription" },
      search: { source: sourceId },
    });
  };
  return useErrorToast({
    persistent: true,
    lead: t({
      comment:
        "Start of a message that stays until closed; the reason follows, then the button “Zur Zeile”. {recordingLabel}: short label of the recording like V-02",
      message: `Eine Zeile von ${recordingLabel} ist nicht gespeichert.`,
    }),
    action: {
      label: t({
        comment:
          "Button in the message “Eine Zeile von V-02 ist nicht gespeichert.”: leads to the transcript line, where the typed text still stands",
        message: "Zur Zeile",
      }),
      run: showTranscriptLine,
    },
  });
}
