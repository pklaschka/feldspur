import { useLingui } from "@lingui/react/macro";
import type { RefObject } from "react";
import type { SourceView, TranscriptLineView } from "../../../../shared/api.ts";
import { useCommand, useEscapeCommand } from "../../../commands/index.ts";
import { announce } from "../../../ui/index.ts";
import { TRANSCRIPTION_COMMANDS } from "../commands.ts";
import type { RecordingPlayer } from "../recording/recordingPlayer.ts";
import { splitEditedTranscriptLine, type ChangeTranscriptLines } from "./editedTranscriptLineActions.ts";
import { finishTranscriptLineEdit } from "./transcriptLineEdit.ts";
import { formatTranscriptLineTime, splitTranscriptLineText } from "./transcriptLines.ts";

/** What `useEditedTranscriptLineCommands` needs of the open editor. */
export interface EditedTranscriptLineCommandsInput {
  /** The open recording. */
  source: SourceView;
  /** The line being edited. */
  transcriptLine: TranscriptLineView;
  player: RecordingPlayer;
  /** Time mark of the recording's next line, in ms from the start of the file; `null` after the last. */
  nextAtMediaMs: number | null;
  /** Text and speaker as they stand in the fields. */
  text: string;
  speaker: string;
  /** Where the text cursor stood when the fields were last drawn, as an index into `text`. */
  caretIndex: number;
  textFieldRef: RefObject<HTMLTextAreaElement | null>;
  changeTranscriptLines: ChangeTranscriptLines;
  /** Runs a change of the line and shows its failure at the line. */
  runTranscriptLineChange: (change: Promise<unknown>) => void;
}

/**
 * Attaches the commands of the edited line while its editor is open: “fertig” (Esc), “Zeit hierher” (not while the
 * original is missing: there is no point heard) and “Hier teilen” (not with the text cursor at the start or the end).
 * The point heard is read from the player as a command runs.
 */
export function useEditedTranscriptLineCommands(input: EditedTranscriptLineCommandsInput): void {
  const { t } = useLingui();
  const {
    source,
    transcriptLine,
    player,
    nextAtMediaMs,
    text,
    speaker,
    caretIndex,
    textFieldRef,
    changeTranscriptLines,
    runTranscriptLineChange,
  } = input;
  const isOriginalMissing = source.file === "missing";
  // The point heard is read as the button is pressed; without the original there is none, and the split is guessed.
  const getPositionMediaMs = () => (isOriginalMissing ? null : player.getSnapshot().positionMediaMs);
  const getTranscriptLineSplit = (atCaretIndex: number) =>
    splitTranscriptLineText({ atMediaMs: transcriptLine.atMediaMs, text }, atCaretIndex, {
      positionMediaMs: getPositionMediaMs(),
      nextAtMediaMs,
    });
  const setTimeToPosition = () => {
    const atMediaMs = Math.round(player.getSnapshot().positionMediaMs);
    const transcriptLineTime = formatTranscriptLineTime(source, atMediaMs);
    const timeMarkText = t({
      comment:
        "Read out after “Zeit hierher” set the time mark of the edited transcript line; {transcriptLineTime}: the new time, such as 10:40:31",
      message: `Zeitmarke ${transcriptLineTime}`,
    });
    runTranscriptLineChange(
      changeTranscriptLines((platform) => platform.updateTranscriptLine(transcriptLine.id, { atMediaMs })).then(() =>
        announce(timeMarkText),
      ),
    );
  };
  const splitAtCaret = () => {
    const transcriptLineSplit = getTranscriptLineSplit(textFieldRef.current?.selectionStart ?? caretIndex);
    if (transcriptLineSplit)
      runTranscriptLineChange(
        splitEditedTranscriptLine(changeTranscriptLines, transcriptLine, speaker, transcriptLineSplit),
      );
  };
  useEscapeCommand(TRANSCRIPTION_COMMANDS.finishTranscriptLineEdit, finishTranscriptLineEdit);
  useCommand(TRANSCRIPTION_COMMANDS.setTranscriptLineTimeToPosition, setTimeToPosition, !isOriginalMissing);
  useCommand(TRANSCRIPTION_COMMANDS.splitTranscriptLine, splitAtCaret, getTranscriptLineSplit(caretIndex) !== null);
}
