import { msg } from "@lingui/core/macro";
import { useLingui } from "@lingui/react";
import type { SourceView } from "../../../../../shared/api/index.ts";
import { announce } from "../../../../ui/index.ts";
import type { RecordingPlayer } from "../../recordingPlayer/index.ts";
import type { ChangeTranscriptLines } from "./editedTranscriptLineActions.ts";
import { formatTranscriptLineTime } from "../transcriptLines.ts";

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
