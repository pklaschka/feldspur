import { useQueryClient } from "@tanstack/react-query";
import { useEffect, useEffectEvent, useState } from "react";
import type { SourceView, TranscriptLineView } from "../../../../../shared/api/index.ts";
import { setSessionView } from "../../../../platform/index.ts";
import { transcription } from "../../store.ts";
import type { ChangeTranscriptLines } from "./editedTranscriptLineActions.ts";
import { reopenTranscriptLineEditor, setEditedTranscriptLineDraft } from "./transcriptLineEdit.ts";
import {
  findUnsavedTranscriptLineEdit,
  forgetUnsavedTranscriptLineEdit,
  keepUnsavedTranscriptLineEdit,
  refuseUnsavedTranscriptLineEdit,
} from "./unsavedTranscriptLineEdits.ts";
import { useUnsavedTranscriptLineToast } from "./useUnsavedTranscriptLineToast.ts";
import { useSavingEditedTranscriptLineWhenWindowLeaves } from "./useSavingEditedTranscriptLineWhenWindowLeaves.ts";
import { getTranscriptLinePatch } from "../../model/index.ts";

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
 * Speaker and text of the edited line as they currently are in its fields, and how they are stored: when the line is
 * left (`editTranscriptLine` in `transcriptLineEdit.ts`), exactly the fields that changed are stored. If that fails,
 * the line opens again with what was in its fields and the reason; where it cannot (another recording is open, another
 * line is being edited), a message offers the way back to it, and it opens with its recording. An imported line that
 * was taken up counts as read, also unchanged. While the line stays in work, what changed so far can be stored too
 * (`saveEditedTranscriptLineChangesSoFar`, as the window goes to the background or a dialog opens); a failure then says
 * so in a message.
 *
 * @param sessionId The session of the recording.
 * @param source The recording of the line.
 */
export function useTranscriptLineDraft(
  sessionId: string,
  source: SourceView,
  transcriptLine: TranscriptLineView,
  changeTranscriptLines: ChangeTranscriptLines,
): TranscriptLineDraft {
  const queryClient = useQueryClient();
  const [unsavedEdit] = useState(() => findUnsavedTranscriptLineEdit(transcriptLine.id));
  const [speaker, setSpeaker] = useState(unsavedEdit?.speaker ?? transcriptLine.speaker);
  const [text, setText] = useState(unsavedEdit?.text ?? transcriptLine.text);
  const [error, setError] = useState<unknown>(unsavedEdit?.error ?? null);
  const showUnsavedTranscriptLineToast = useUnsavedTranscriptLineToast(sessionId, source, transcriptLine.id);
  // An edit on its way is what the line will hold: the project's own text is about to be replaced.
  const findPatch = () => {
    const lastEdit = findUnsavedTranscriptLineEdit(transcriptLine.id);
    return getTranscriptLinePatch(lastEdit && !lastEdit.error ? lastEdit : transcriptLine, { speaker, text });
  };
  const storePatch = (patch: { speaker?: string; text?: string }) => {
    const keptEdit = keepUnsavedTranscriptLineEdit(transcriptLine.id, { speaker, text });
    const isLatestEdit = () => findUnsavedTranscriptLineEdit(transcriptLine.id) === keptEdit;
    void changeTranscriptLines(async (platform) => {
      // Run again by “Erneut versuchen” after a newer edit: the newer one stays, this one must not overwrite it.
      if (!isLatestEdit()) return platform.getSession(sessionId);
      const sessionView = await platform.updateTranscriptLine(transcriptLine.id, patch);
      await setSessionView(queryClient, sessionId, sessionView, () => {
        if (isLatestEdit()) forgetUnsavedTranscriptLineEdit(transcriptLine.id);
      });
      return sessionView;
    }).catch((saveError: unknown) => {
      if (!isLatestEdit()) return;
      refuseUnsavedTranscriptLineEdit(keptEdit, saveError);
      // Taken up again before the answer came: its editor is open already and does not say why.
      const isEditedAgain = transcription.get().editedTranscriptLineId === transcriptLine.id;
      if (isEditedAgain || !reopenTranscriptLineEditor(source.id, transcriptLine.id))
        showUnsavedTranscriptLineToast(saveError);
    });
  };
  // Stores what the fields hold at the last rendering: exactly what changed; an unchanged imported line is marked as
  // read.
  const saveDraft = useEffectEvent(() => {
    const patch = findPatch();
    if (patch) return storePatch(patch);
    if (findUnsavedTranscriptLineEdit(transcriptLine.id)?.error) forgetUnsavedTranscriptLineEdit(transcriptLine.id);
    // A changed line is marked as read by the change itself; an unchanged one here.
    if (transcriptLine.isUnreadImport)
      void changeTranscriptLines((platform) => platform.markTranscriptLinesRead([transcriptLine.id])).catch(() => {});
  });
  // Stores what changed so far and leaves the line in work; an unchanged imported one stays unread.
  const saveChangesSoFar = useEffectEvent(() => {
    const patch = findPatch();
    if (patch) storePatch(patch);
  });
  // Whether leaving the line now would change it, asked by the module below before it moves on.
  const hasChanges = useEffectEvent(() => findPatch() !== null);
  // Syncs the module that moves from line to line (outside React) with this editor: leaving the line stores this draft.
  useEffect(() => {
    setEditedTranscriptLineDraft({
      save: () => saveDraft(),
      saveChangesSoFar: () => saveChangesSoFar(),
      hasChanges: () => hasChanges(),
    });
  }, [transcriptLine.id]);
  useSavingEditedTranscriptLineWhenWindowLeaves();
  // “Erneut versuchen” in the band stored the refused edit meanwhile: the project holds it, the reason no longer
  // applies.
  const isRefusedEditStored =
    unsavedEdit !== null && error === unsavedEdit.error && !getTranscriptLinePatch(transcriptLine, unsavedEdit);
  return { speaker, setSpeaker, text, setText, error: isRefusedEditStored ? null : error, setError };
}
