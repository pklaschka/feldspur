/**
 * What the buttons of the edited transcript line do to the project, without React: split it, delete it. Each returns
 * a promise whose failure the editor shows at the line.
 */
import type { SessionView, TranscriptLineSplit, TranscriptLineView } from "../../../../../shared/api.ts";
import type { Platform } from "../../../../platform/index.ts";
import {
  focusByAttribute,
  TRANSCRIPT_LINE_TEXT_ATTRIBUTE,
  NEW_TRANSCRIPT_LINE_TEXT_FIELD_ATTRIBUTE,
} from "../../textFields/focusTargets.ts";
import { transcription } from "../../store.ts";
import { runWithTranscriptLineDraftHeld, showTranscriptLineEditor } from "./transcriptLineEdit.ts";
import { forgetUnsavedTranscriptLineEdit } from "./unsavedTranscriptLineEdits.ts";

/**
 * Makes a call that answers with the session's new view and puts it into the cache (`useTranscriptLineChangeFunction`).
 */
export type ChangeTranscriptLines = (call: (platform: Platform) => Promise<SessionView>) => Promise<SessionView>;

/**
 * “Hier teilen”: splits the line in one step and takes the second half up for editing, the text cursor at its start.
 * Both halves get the speaker as it stands in the field, so a changed one is stored before the split (a step of its
 * own).
 *
 * @param speaker The speaker label as it stands in the field.
 * @param split The two texts and the second half's time mark (`splitTranscriptLineText`).
 */
export async function splitEditedTranscriptLine(
  changeTranscriptLines: ChangeTranscriptLines,
  transcriptLine: Pick<TranscriptLineView, "id" | "speaker">,
  speaker: string,
  split: TranscriptLineSplit,
): Promise<void> {
  let secondTranscriptLineId: string | null = null;
  await runWithTranscriptLineDraftHeld(transcriptLine.id, () =>
    changeTranscriptLines(async (platform) => {
      if (speaker.trim() !== transcriptLine.speaker)
        await platform.updateTranscriptLine(transcriptLine.id, { speaker: speaker.trim() });
      const transcriptLineSplit = await platform.splitTranscriptLine(transcriptLine.id, split);
      secondTranscriptLineId = transcriptLineSplit.secondTranscriptLineId;
      return transcriptLineSplit.sessionView;
    }),
  );
  forgetUnsavedTranscriptLineEdit(transcriptLine.id);
  // Only once the list knows the second half: a line it does not have is never the edited one. Whoever has gone on to
  // another line meanwhile stays there.
  if (transcription.get().editedTranscriptLineId === transcriptLine.id)
    showTranscriptLineEditor(secondTranscriptLineId, 0);
}

/**
 * “Zeile löschen”: removes the line at once (the message with “Rückgängig” comes by itself) and puts the focus on the
 * text of the next line, after the last one into the row for new lines.
 *
 * @param nextTranscriptLineId Id of the recording's next line; `null` after the last.
 */
export async function deleteEditedTranscriptLine(
  changeTranscriptLines: ChangeTranscriptLines,
  transcriptLineId: string,
  nextTranscriptLineId: string | null,
): Promise<void> {
  await runWithTranscriptLineDraftHeld(transcriptLineId, () =>
    changeTranscriptLines((platform) => platform.deleteTranscriptLine(transcriptLineId)),
  );
  forgetUnsavedTranscriptLineEdit(transcriptLineId);
  // Whoever has gone on to another line meanwhile stays there.
  const { editedTranscriptLineId } = transcription.get();
  if (editedTranscriptLineId !== null && editedTranscriptLineId !== transcriptLineId) return;
  showTranscriptLineEditor(null);
  if (nextTranscriptLineId) focusByAttribute(TRANSCRIPT_LINE_TEXT_ATTRIBUTE, nextTranscriptLineId);
  else focusByAttribute(NEW_TRANSCRIPT_LINE_TEXT_FIELD_ATTRIBUTE);
}
