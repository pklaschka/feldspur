import { useEffect, useEffectEvent, useState } from "react";
import type { TranscriptLineView } from "../../../../shared/api.ts";
import type { ChangeTranscriptLines } from "./editedTranscriptLineActions.ts";
import {
  findFailedTranscriptLineEdit,
  reopenFailedTranscriptLineEdit,
  setEditedTranscriptLineSave,
} from "./transcriptLineEdit.ts";
import { getTranscriptLinePatch } from "./transcriptLines.ts";

/** What `useTranscriptLineDraft` gives the editor of a line. */
export interface TranscriptLineDraft {
  speaker: string;
  setSpeaker: (speaker: string) => void;
  text: string;
  setText: (text: string) => void;
  /** Why the last change of this line failed; `null` for none. Shown at the line. */
  error: unknown;
  setError: (error: unknown) => void;
}

/**
 * Speaker and text of the edited line as they stand in its fields, and their storing: as the line is left
 * (`editTranscriptLine` in `transcriptLineEdit.ts`), exactly the fields that changed are stored. If that fails, the line opens again with
 * what stood in its fields and the reason. An imported line that was taken up counts as read, also unchanged.
 */
export function useTranscriptLineDraft(
  transcriptLine: TranscriptLineView,
  changeTranscriptLines: ChangeTranscriptLines,
): TranscriptLineDraft {
  const [failedTranscriptLineEdit] = useState(() => findFailedTranscriptLineEdit(transcriptLine.id));
  const [speaker, setSpeaker] = useState(failedTranscriptLineEdit?.speaker ?? transcriptLine.speaker);
  const [text, setText] = useState(failedTranscriptLineEdit?.text ?? transcriptLine.text);
  const [error, setError] = useState<unknown>(failedTranscriptLineEdit?.error ?? null);
  const saveDraft = useEffectEvent(() => {
    const patch = getTranscriptLinePatch(transcriptLine, { speaker, text });
    if (patch) {
      const reopenWithDraft = (saveError: unknown) =>
        reopenFailedTranscriptLineEdit(transcriptLine.id, { speaker, text, error: saveError });
      return void changeTranscriptLines((platform) => platform.updateTranscriptLine(transcriptLine.id, patch)).catch(
        reopenWithDraft,
      );
    }
    // A changed line is marked as read by the change itself; an unchanged one here.
    if (transcriptLine.isUnreadImport)
      void changeTranscriptLines((platform) => platform.markTranscriptLinesRead([transcriptLine.id])).catch(() => {});
  });
  // Syncs the module that moves from line to line (outside React) with this editor: leaving the line stores this draft.
  useEffect(() => {
    setEditedTranscriptLineSave(() => saveDraft());
  }, [transcriptLine.id]);
  return { speaker, setSpeaker, text, setText, error, setError };
}
