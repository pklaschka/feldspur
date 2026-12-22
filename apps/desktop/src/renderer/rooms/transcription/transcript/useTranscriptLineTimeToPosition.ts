import { msg } from "@lingui/core/macro";
import { useLingui } from "@lingui/react";
import type { SourceView } from "../../../../shared/api.ts";
import { useCommand } from "../../../commands/index.ts";
import { useErrorToast } from "../../../errors/index.ts";
import { announce } from "../../../ui/index.ts";
import { TRANSCRIPTION_COMMANDS } from "../commands.ts";
import type { RecordingPlayer } from "../recording/recordingPlayer.ts";
import { transcription } from "../store.ts";
import type { ChangeTranscriptLines } from "./editedTranscriptLineActions.ts";
import { formatTranscriptLineTime } from "./transcriptLines.ts";
import { goOnToNextTranscriptLineTime } from "./transcriptLineTimeCorrection.ts";
import { getFocusedTranscriptLineId, useFocusedTranscriptLineId } from "./useFocusedTranscriptLineId.ts";
import { useTranscriptLineChangeFunction } from "./useTranscriptLineChangeFunction.ts";

/**
 * Gives the function behind “Zeit hierher”: sets the time mark of a line to the point heard as it is called, and reads
 * the new time out. The promise fails when the change was refused.
 */
export function useSetTimeToPositionFunction(
  source: SourceView,
  player: RecordingPlayer,
  changeTranscriptLines: ChangeTranscriptLines,
): (transcriptLineId: string) => Promise<void> {
  // Not `t` of the macro: with it the React Compiler leaves this function out, and each drawing makes a new one.
  const { i18n } = useLingui();
  return async (transcriptLineId) => {
    const atMediaMs = Math.round(player.getSnapshot().positionMediaMs);
    const transcriptLineTime = formatTranscriptLineTime(source, atMediaMs);
    await changeTranscriptLines((platform) => platform.updateTranscriptLine(transcriptLineId, { atMediaMs }));
    announce(
      i18n._(
        msg({
          comment:
            "Read out after “Zeit hierher” set the time mark of a transcript line; {transcriptLineTime}: the new time, such as 10:40:31",
          message: `Zeitmarke ${transcriptLineTime}`,
        }),
      ),
    );
  };
}

/**
 * “Zeit hierher” on the closed lines of the list, without taking a line up: gives the function for the button of each
 * row, and attaches the key (Mod + T) while a closed line has the focus. Both set the time mark and move the focus on
 * to the next line (`goOnToNextTranscriptLineTime`); while a line is in work, the focus stays in it. While a line is
 * edited, the key belongs to that line (`useEditedTranscriptLineCommands`).
 *
 * @returns The function; the same one from one drawing to the next, so the rows in `memo` are not drawn anew.
 */
export function useClosedTranscriptLineTimeToPosition(
  sessionId: string,
  source: SourceView,
  player: RecordingPlayer,
): (transcriptLineId: string) => void {
  const changeTranscriptLines = useTranscriptLineChangeFunction(sessionId);
  const setTimeToPosition = useSetTimeToPositionFunction(source, player, changeTranscriptLines);
  const showErrorToast = useErrorToast();
  const isTranscriptLineEdited = transcription.useValue((state) => state.editedTranscriptLineId !== null);
  const isTranscriptLineFocused = useFocusedTranscriptLineId() !== null;
  const setClosedTranscriptLineTime = (transcriptLineId: string) => {
    void setTimeToPosition(transcriptLineId).catch(showErrorToast);
    if (transcription.get().editedTranscriptLineId === null) goOnToNextTranscriptLineTime(transcriptLineId);
  };
  useCommand(
    TRANSCRIPTION_COMMANDS.setTranscriptLineTimeToPosition,
    () => {
      const focusedTranscriptLineId = getFocusedTranscriptLineId();
      if (focusedTranscriptLineId !== null) setClosedTranscriptLineTime(focusedTranscriptLineId);
    },
    source.file !== "missing" && !isTranscriptLineEdited && isTranscriptLineFocused,
  );
  return setClosedTranscriptLineTime;
}
