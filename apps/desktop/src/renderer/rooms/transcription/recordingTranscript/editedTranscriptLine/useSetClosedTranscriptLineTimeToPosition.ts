import type { SourceView } from "../../../../../shared/api/index.ts";
import { useErrorToast } from "../../../../errors/index.ts";
import type { RecordingPlayer } from "../../recordingPlayer/index.ts";
import { transcription } from "../../store.ts";
import { goOnToNextTranscriptLineTime } from "./transcriptLineTimeCorrection.ts";
import { useSetTranscriptLineTimeToPositionFunction } from "./useSetTranscriptLineTimeToPositionFunction.ts";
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
