import { useLingui } from "@lingui/react/macro";
import { useId } from "react";
import type { SourceView, TranscriptLineView } from "../../../../../shared/api.ts";
import { ErrorNote } from "../../../../errors/index.ts";
import { Button, Kbd, TextArea, Tooltip, useFieldTooltipHandlers } from "../../../../ui/index.ts";
import { NEW_TRANSCRIPT_LINE_TEXT_FIELD_ATTRIBUTE } from "../../textFields/focusTargets.ts";
import type { RecordingPlayer } from "../../recording/recordingPlayer.ts";
import { RecordingPointTime } from "../../subject/RecordingPointTime.tsx";
import type { NewTranscriptLine } from "./newTranscriptLineDraft.ts";
import { TranscriptLineSpeakerInput } from "../editedTranscriptLine/TranscriptLineSpeakerInput.tsx";
import { useNewTranscriptLineTyping } from "./useNewTranscriptLineTyping.ts";
import styles from "./NewTranscriptLineRow.module.css";

/** Properties of `NewTranscriptLineRow`. */
export interface NewTranscriptLineRowProps {
  /** The open recording, into which the line is written. */
  source: SourceView;
  player: RecordingPlayer;
  /** The recording's lines, those on their way into the project included, sorted by their time mark. */
  transcriptLines: readonly TranscriptLineView[];
  /** Creates the line; the row empties its text at once. */
  onCreateTranscriptLine: (newTranscriptLine: NewTranscriptLine) => void;
  /** Why the last line could not be created; its text is back in the field. `null` for none. */
  creationError: unknown;
}

/**
 * The row at the bottom of the lines in which one transcribes (“Eingabezeile”): the time the new line will get, the
 * speaker label (“Wer”), the text, and “Zeile anlegen”. The time runs a moment before the point heard and freezes
 * with the first character typed: a line's time mark is where the words one began to type were heard
 * (`newTranscriptLineTime.ts`), not where Enter fell. A label typed in front
 * (“B1: ”) moves into the speaker field, and Backspace right after brings it back. Enter creates the line, empties the
 * text and keeps the focus; the playback runs on. The draft lives in the room's store, so it survives leaving the
 * recording; it is never turned into a line by itself. Disabled while the recording's original is missing: without a
 * point heard there is no time mark.
 */
export function NewTranscriptLineRow(props: NewTranscriptLineRowProps) {
  const { t } = useLingui();
  const { source } = props;
  const {
    newTranscriptLineDraft,
    transcriptLineTime,
    setSpeaker,
    changeText,
    createTranscriptLine,
    handleTextKeyDown,
  } = useNewTranscriptLineTyping(props);
  const isOriginalMissing = source.file === "missing";
  return (
    <div className={styles.newTranscriptLineRow}>
      {props.creationError !== null && (
        <div className={styles.error}>
          <ErrorNote error={props.creationError} />
        </div>
      )}
      <NewTranscriptLineTime source={source} transcriptLineTime={transcriptLineTime} />
      <TranscriptLineSpeakerInput
        className={styles.speaker}
        speaker={newTranscriptLineDraft.speaker}
        setSpeaker={setSpeaker}
        disabled={isOriginalMissing}
        placeholder={t({
          comment: "Placeholder of the narrow field for the speaker label at a new transcript line: who speaks",
          message: "Wer",
        })}
      />
      <TextArea
        className={styles.text}
        rows={1}
        {...{ [NEW_TRANSCRIPT_LINE_TEXT_FIELD_ATTRIBUTE]: "" }}
        value={newTranscriptLineDraft.text}
        disabled={isOriginalMissing}
        aria-label={t({
          comment: "Name of the text field of the row for a new transcript line in the room “Transkription”",
          message: "Neue Zeile",
        })}
        onChange={(event) => changeText(event.target.value)}
        onKeyDown={handleTextKeyDown}
      />
      <CreateTranscriptLineButton disabled={isOriginalMissing} onClick={createTranscriptLine} />
    </div>
  );
}

/**
 * The time the new line will get, in front of its fields. What it means stands in a tooltip while the pointer rests
 * on it; the time takes no focus, so the keyboard does not bring the tooltip up.
 */
function NewTranscriptLineTime(props: { source: SourceView; transcriptLineTime: string }) {
  const { t } = useLingui();
  const tooltipId = useId();
  const { onPointerEnter, onPointerLeave } = useFieldTooltipHandlers(tooltipId);
  return (
    <>
      {/* plain: the time of the new line; the `<time>` inside says what it is */}
      <span
        className={styles.time}
        aria-describedby={tooltipId}
        onPointerEnter={onPointerEnter}
        onPointerLeave={onPointerLeave}
      >
        <RecordingPointTime source={props.source}>{props.transcriptLineTime}</RecordingPointTime>
      </span>
      <Tooltip id={tooltipId} describes>
        {t({
          comment: "Tooltip of the time in front of the row for a new transcript line in the room “Transkription”",
          message: "Zeitmarke der neuen Zeile: kurz vor der Stelle, die du gerade hörst",
        })}
      </Tooltip>
    </>
  );
}

/** “Zeile anlegen” with its key Enter: does what Enter in the text field does. */
function CreateTranscriptLineButton(props: { disabled: boolean; onClick: () => void }) {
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
