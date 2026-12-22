import { useLingui } from "@lingui/react/macro";
import type { SourceView } from "../../../../shared/api.ts";
import { ErrorNote } from "../../../errors/index.ts";
import { Button, Kbd, TextArea, TextInput } from "../../../ui/index.ts";
import { NEW_LINE_TEXT_FIELD_ATTRIBUTE } from "../focusTargets.ts";
import type { RecordingPlayer } from "../recording/recordingPlayer.ts";
import type { NewLine } from "./newLineDraft.ts";
import { useNewLineTyping } from "./useNewLineTyping.ts";
import styles from "./NewLineRow.module.css";

/** Properties of `NewLineRow`. */
export interface NewLineRowProps {
  /** The open recording, into which the line is written. */
  source: SourceView;
  player: RecordingPlayer;
  /** Creates the line; the row empties its text at once. */
  onCreateLine: (newLine: NewLine) => void;
  /** Why the last line could not be created; its text is back in the field. `null` for none. */
  creationError: unknown;
}

/**
 * The row at the bottom of the lines in which one transcribes (“Eingabezeile”): the time the new line will get, the
 * speaker label (“Wer”), the text, and “Zeile anlegen”. The time shows the point heard and freezes with the first
 * character typed: a line's time mark is where one began to type, not where Enter fell. A label typed in front
 * (“B1: ”) moves into the speaker field, and Backspace right after brings it back. Enter creates the line, empties the
 * text and keeps the focus; the playback runs on. The draft lives in the room's store, so it survives leaving the
 * recording; it is never turned into a line by itself. Disabled while the recording's original is missing: without a
 * point heard there is no time mark.
 */
export function NewLineRow(props: NewLineRowProps) {
  const { t } = useLingui();
  const { source } = props;
  const { newLineDraft, lineTime, setSpeaker, changeText, createLine, handleTextKeyDown } = useNewLineTyping(props);
  const isOriginalMissing = source.file === "missing";
  const speakerLabel = t({
    comment: "Name and tooltip of the field for who speaks, at a transcript line",
    message: "Sprecherkürzel",
  });
  return (
    <div className={styles.newLineRow}>
      {props.creationError !== null && (
        <div className={styles.error}>
          <ErrorNote error={props.creationError} />
        </div>
      )}
      <span
        className={styles.time}
        title={t({
          comment: "Tooltip of the time in front of the row for a new transcript line in the room “Transkription”",
          message: "Zeitmarke der neuen Zeile: die Stelle, die du gerade hörst",
        })}
      >
        {lineTime}
      </span>
      <TextInput
        className={styles.speaker}
        value={newLineDraft.speaker}
        disabled={isOriginalMissing}
        aria-label={speakerLabel}
        title={speakerLabel}
        placeholder={t({
          comment: "Placeholder of the narrow field for the speaker label at a new transcript line: who speaks",
          message: "Wer",
        })}
        onChange={(event) => setSpeaker(event.target.value)}
      />
      <TextArea
        className={styles.text}
        rows={1}
        {...{ [NEW_LINE_TEXT_FIELD_ATTRIBUTE]: "" }}
        value={newLineDraft.text}
        disabled={isOriginalMissing}
        aria-label={t({
          comment: "Name of the text field of the row for a new transcript line in the room “Transkription”",
          message: "Neue Zeile",
        })}
        onChange={(event) => changeText(event.target.value)}
        onKeyDown={handleTextKeyDown}
      />
      <CreateLineButton disabled={isOriginalMissing} onClick={createLine} />
    </div>
  );
}

/** “Zeile anlegen” with its key Enter: does what Enter in the text field does. */
function CreateLineButton(props: { disabled: boolean; onClick: () => void }) {
  const { t } = useLingui();
  return (
    <Button className={styles.create} disabled={props.disabled} onClick={props.onClick}>
      {t({
        comment: "Button of the row for a new transcript line in the room “Transkription”; the key Enter follows",
        message: "Zeile anlegen",
      })}{" "}
      <Kbd>{t({ comment: "Name of the Enter key as shown on the button “Zeile anlegen”", message: "Enter" })}</Kbd>
    </Button>
  );
}
