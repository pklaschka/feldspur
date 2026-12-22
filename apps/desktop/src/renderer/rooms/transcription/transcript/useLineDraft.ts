import { useEffect, useEffectEvent, useState } from "react";
import type { TranscriptView } from "../../../../shared/api.ts";
import type { ChangeLines } from "./editedLineActions.ts";
import { findFailedLineEdit, reopenFailedLineEdit, setEditedLineSave } from "./lineEdit.ts";
import { getLinePatch } from "./lines.ts";

/** What `useLineDraft` gives the editor of a line. */
export interface LineDraft {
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
 * (`editLine` in `lineEdit.ts`), exactly the fields that changed are stored. If that fails, the line opens again with
 * what stood in its fields and the reason. An imported line that was taken up counts as read, also unchanged.
 */
export function useLineDraft(line: TranscriptView, changeLines: ChangeLines): LineDraft {
  const [failedLineEdit] = useState(() => findFailedLineEdit(line.id));
  const [speaker, setSpeaker] = useState(failedLineEdit?.speaker ?? line.speaker);
  const [text, setText] = useState(failedLineEdit?.text ?? line.text);
  const [error, setError] = useState<unknown>(failedLineEdit?.error ?? null);
  const saveDraft = useEffectEvent(() => {
    const patch = getLinePatch(line, { speaker, text });
    if (patch) {
      const reopenWithDraft = (saveError: unknown) =>
        reopenFailedLineEdit(line.id, { speaker, text, error: saveError });
      return void changeLines((platform) => platform.updateTranscriptLine(line.id, patch)).catch(reopenWithDraft);
    }
    // A changed line is marked as read by the change itself; an unchanged one here.
    if (line.isUnreadImport)
      void changeLines((platform) => platform.markTranscriptLinesRead([line.id])).catch(() => {});
  });
  // Syncs the module that moves from line to line (outside React) with this editor: leaving the line stores this draft.
  useEffect(() => {
    setEditedLineSave(() => saveDraft());
  }, [line.id]);
  return { speaker, setSpeaker, text, setText, error, setError };
}
