import { msg } from "@lingui/core/macro";
import { useLingui } from "@lingui/react";
import type { SourceView } from "../../../../shared/api.ts";
import { useErrorToast } from "../../../errors/index.ts";
import { announce } from "../../../ui/index.ts";
import type { RecordingPlayer } from "../recording/recordingPlayer.ts";
import { transcription } from "../store.ts";
import type { ChangeTranscriptLines } from "./editedTranscriptLineActions.ts";
import { formatTranscriptLineTime } from "./transcriptLines.ts";
import { goOnToNextTranscriptLineTime } from "./transcriptLineTimeCorrection.ts";
import { useTranscriptLineChangeFunction } from "./useTranscriptLineChangeFunction.ts";

/**
 * “Zeit hierher” on the closed lines of the list, without taking a line up: gives the function for the button of each
 * row. It sets the time mark and moves the focus on to the button of the next line (`goOnToNextTranscriptLineTime`),
 * so Space corrects line after line; while a line is in work, the focus stays in it.
 *
 * @returns The function; the same one from one drawing to the next, so the rows in `memo` are not drawn anew.
 */
export function useSetClosedTranscriptLineTimeToPosition(
  sessionId: string,
  source: SourceView,
  player: RecordingPlayer,
): (transcriptLineId: string) => void {
  const changeTranscriptLines = useTranscriptLineChangeFunction(sessionId);
  const setTranscriptLineTimeToPosition = useSetTranscriptLineTimeToPositionFunction(
    source,
    player,
    changeTranscriptLines,
  );
  const showErrorToast = useErrorToast();
  return (transcriptLineId) => {
    void setTranscriptLineTimeToPosition(transcriptLineId).catch(showErrorToast);
    if (transcription.get().editedTranscriptLineId === null) goOnToNextTranscriptLineTime(transcriptLineId);
  };
}

/**
 * Gives the function behind “Zeit hierher”: sets the time mark of a line to the point heard as it is called, and reads
 * the new time out. The promise fails when the change was refused.
 */
export function useSetTranscriptLineTimeToPositionFunction(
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
