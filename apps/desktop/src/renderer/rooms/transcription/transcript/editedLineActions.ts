/**
 * What the buttons of the edited transcript line do to the project, without React: split it, delete it. Each returns
 * a promise whose failure the editor shows at the line.
 */
import type { SessionView, TranscriptLineSplit, TranscriptView } from "../../../../shared/api.ts";
import type { Platform } from "../../../platform/index.ts";
import { focusByAttribute, NEW_LINE_TEXT_FIELD_ATTRIBUTE } from "../focusTargets.ts";
import { LINE_TEXT_ATTRIBUTE, showLineEditor } from "./lineEdit.ts";

/** Makes a call that answers with the session's new view and puts it into the cache (`useLineChangeFunction`). */
export type ChangeLines = (call: (platform: Platform) => Promise<SessionView>) => Promise<SessionView>;

/**
 * “Hier teilen”: splits the line in one step and takes the second half up for editing, the text cursor at its start.
 * Both halves get the speaker as it stands in the field, so a changed one is stored before the split (a step of its
 * own).
 *
 * @param speaker The speaker label as it stands in the field.
 * @param split The two texts and the second half's time mark (`splitLineText`).
 */
export function splitEditedLine(
  changeLines: ChangeLines,
  line: Pick<TranscriptView, "id" | "speaker">,
  speaker: string,
  split: TranscriptLineSplit,
): Promise<unknown> {
  let secondLineId: string | null = null;
  return changeLines(async (platform) => {
    if (speaker.trim() !== line.speaker) await platform.updateTranscriptLine(line.id, { speaker: speaker.trim() });
    const lineSplit = await platform.splitTranscriptLine(line.id, split);
    secondLineId = lineSplit.secondLineId;
    return lineSplit.sessionView;
    // Only once the list knows the second half: a line it does not have is never the edited one. The draft is dealt
    // with by the split, so it is not stored once more.
  }).then(() => showLineEditor(secondLineId, 0));
}

/**
 * “Zeile löschen”: removes the line at once (the message with “Rückgängig” comes by itself) and puts the focus on the
 * text of the next line, after the last one into the row for new lines.
 *
 * @param nextLineId Id of the recording's next line; `null` after the last.
 */
export function deleteEditedLine(
  changeLines: ChangeLines,
  lineId: string,
  nextLineId: string | null,
): Promise<unknown> {
  return changeLines((platform) => platform.deleteTranscriptLine(lineId)).then(() => {
    showLineEditor(null);
    if (nextLineId) focusByAttribute(`${LINE_TEXT_ATTRIBUTE}="${nextLineId}"`);
    else focusByAttribute(NEW_LINE_TEXT_FIELD_ATTRIBUTE);
  });
}
