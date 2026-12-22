import { useLingui } from "@lingui/react/macro";
import type { RefObject } from "react";
import type { SourceView, TranscriptView } from "../../../../shared/api.ts";
import { useCommand, useEscapeCommand } from "../../../commands/index.ts";
import { announce } from "../../../ui/index.ts";
import { TRANSCRIPTION_COMMANDS } from "../commands.ts";
import type { RecordingPlayer } from "../recording/recordingPlayer.ts";
import { splitEditedLine, type ChangeLines } from "./editedLineActions.ts";
import { finishLineEdit } from "./lineEdit.ts";
import { formatLineTime, splitLineText } from "./lines.ts";

/** What `useEditedLineCommands` needs of the open editor. */
export interface EditedLineCommandsInput {
  /** The open recording. */
  source: SourceView;
  /** The line being edited. */
  line: TranscriptView;
  player: RecordingPlayer;
  /** Time mark of the recording's next line, in ms from the start of the file; `null` after the last. */
  nextAtMediaMs: number | null;
  /** Text and speaker as they stand in the fields. */
  text: string;
  speaker: string;
  /** Where the text cursor stood when the fields were last drawn, as an index into `text`. */
  caretIndex: number;
  textFieldRef: RefObject<HTMLTextAreaElement | null>;
  changeLines: ChangeLines;
  /** Runs a change of the line and shows its failure at the line. */
  runLineChange: (change: Promise<unknown>) => void;
}

/**
 * Attaches the commands of the edited line while its editor is open: “fertig” (Esc), “Zeit hierher” (not while the
 * original is missing: there is no point heard) and “Hier teilen” (not with the text cursor at the start or the end).
 * The point heard is read from the player as a command runs.
 */
export function useEditedLineCommands(input: EditedLineCommandsInput): void {
  const { t } = useLingui();
  const { source, line, player, nextAtMediaMs, text, speaker, caretIndex, textFieldRef, changeLines, runLineChange } =
    input;
  const isOriginalMissing = source.file === "missing";
  // The point heard is read as the button is pressed; without the original there is none, and the split is guessed.
  const getPositionMediaMs = () => (isOriginalMissing ? null : player.getSnapshot().positionMediaMs);
  const getLineSplit = (atCaretIndex: number) =>
    splitLineText({ atMediaMs: line.atMediaMs, text }, atCaretIndex, {
      positionMediaMs: getPositionMediaMs(),
      nextAtMediaMs,
    });
  const setTimeToPosition = () => {
    const atMediaMs = Math.round(player.getSnapshot().positionMediaMs);
    const lineTime = formatLineTime(source, atMediaMs);
    const timeMarkText = t({
      comment:
        "Read out after “Zeit hierher” set the time mark of the edited transcript line; {lineTime}: the new time, such as 10:40:31",
      message: `Zeitmarke ${lineTime}`,
    });
    runLineChange(
      changeLines((platform) => platform.updateTranscriptLine(line.id, { atMediaMs })).then(() =>
        announce(timeMarkText),
      ),
    );
  };
  const splitAtCaret = () => {
    const lineSplit = getLineSplit(textFieldRef.current?.selectionStart ?? caretIndex);
    if (lineSplit) runLineChange(splitEditedLine(changeLines, line, speaker, lineSplit));
  };
  useEscapeCommand(TRANSCRIPTION_COMMANDS.finishLineEdit, finishLineEdit);
  useCommand(TRANSCRIPTION_COMMANDS.setLineTimeToPosition, setTimeToPosition, !isOriginalMissing);
  useCommand(TRANSCRIPTION_COMMANDS.splitLine, splitAtCaret, getLineSplit(caretIndex) !== null);
}
