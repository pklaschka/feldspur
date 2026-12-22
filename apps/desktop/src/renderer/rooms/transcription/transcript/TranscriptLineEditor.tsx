import { useLingui } from "@lingui/react/macro";
import { useEffect, useRef, useState, type FocusEvent, type KeyboardEvent, type RefObject } from "react";
import type { SourceView, TranscriptView } from "../../../../shared/api.ts";
import { ErrorNote } from "../../../errors/index.ts";
import { CommandButton, IconButton, TextArea, TextInput } from "../../../ui/index.ts";
import { TRANSCRIPTION_COMMANDS } from "../commands.ts";
import type { RecordingPlayer } from "../recording/recordingPlayer.ts";
import { deleteEditedLine } from "./editedLineActions.ts";
import { editLine, finishLineEdit, getNextCaretIndex } from "./lineEdit.ts";
import { toOneParagraph } from "./lines.ts";
import { useEditedLineCommands } from "./useEditedLineCommands.ts";
import { useLineChangeFunction } from "./useLineChangeFunction.ts";
import { useLineDraft } from "./useLineDraft.ts";
import styles from "./TranscriptLineEditor.module.css";

/** Properties of `TranscriptLineEditor`. */
export interface TranscriptLineEditorProps {
  sessionId: string;
  /** The open recording. */
  source: SourceView;
  /** The line being edited. */
  line: TranscriptView;
  player: RecordingPlayer;
  /** Id of the recording's next line, which Enter moves on to; `null` after the last. */
  nextLineId: string | null;
  /** Time mark of the recording's next line, in ms from the start of the file; `null` after the last. */
  nextAtMediaMs: number | null;
}

/** Enter in one of the line's fields moves on to the next line, after the last one into the row for new lines. */
function moveOnWithEnter(event: KeyboardEvent<HTMLElement>, nextLineId: string | null): void {
  const isInField = event.target instanceof HTMLTextAreaElement || event.target instanceof HTMLInputElement;
  if (!isInField || event.key !== "Enter") return;
  if (event.shiftKey || event.ctrlKey || event.metaKey || event.altKey) return;
  event.preventDefault();
  // Enter that confirms a composed character (IME) is not Enter on the line.
  if (event.nativeEvent.isComposing) return;
  if (nextLineId) editLine(nextLineId);
  else finishLineEdit();
}

/** A click elsewhere finishes the line: the focus left the row, and not because the window lost it. */
function finishWhenFocusLeavesRow(event: FocusEvent<HTMLElement>): void {
  // The row's time is a button too: pressing it moves the playback and keeps the line in work.
  if (event.currentTarget.closest("li")?.contains(event.relatedTarget) || !document.hasFocus()) return;
  editLine(null);
}

/** Keeps the keyboard focus in the text of the edited line: as it is taken up, and when the row moves in the list. */
function useEditedLineFocus(
  line: TranscriptView,
  editorRef: RefObject<HTMLElement | null>,
  textFieldRef: RefObject<HTMLTextAreaElement | null>,
): void {
  // Syncs the keyboard focus with the line taken up: into its text, the cursor where the line was clicked (at the end
  // by keyboard).
  useEffect(() => {
    const startCaretIndex = getNextCaretIndex(line.id) ?? textFieldRef.current?.value.length ?? 0;
    textFieldRef.current?.focus();
    textFieldRef.current?.setSelectionRange(startCaretIndex, startCaretIndex);
  }, [line.id, textFieldRef]);
  // Syncs the keyboard focus with the row's place in the list: “Zeit hierher” moves the row, and a moved element can
  // lose the focus it had.
  useEffect(() => {
    if (!editorRef.current?.contains(document.activeElement)) textFieldRef.current?.focus();
  }, [line.atMediaMs, editorRef, textFieldRef]);
}

/**
 * The fields and buttons of the transcript line being edited (“Zeile in Arbeit”), in the place of its speaker and
 * text: the speaker label, the text with the cursor where the line was clicked, and below them “Zeit hierher” (sets
 * the time mark to the point heard), “Hier teilen” (splits at the cursor) and “Zeile löschen”. What changed is stored
 * as the line is left (Esc, Enter, Alt + arrow, a click elsewhere); the time mark never changes by itself, and the
 * playback does not jump. Attaches the commands of the edited line while it is open. Only for the one line whose id
 * the room's store names as edited.
 */
export function TranscriptLineEditor(props: TranscriptLineEditorProps) {
  const { t } = useLingui();
  const { line, source, nextLineId } = props;
  const changeLines = useLineChangeFunction(props.sessionId);
  const { speaker, setSpeaker, text, setText, error, setError } = useLineDraft(line, changeLines);
  const [caretIndex, setCaretIndex] = useState(() => getNextCaretIndex(line.id) ?? text.length);
  const editorRef = useRef<HTMLDivElement>(null);
  const textFieldRef = useRef<HTMLTextAreaElement>(null);
  const isOriginalMissing = source.file === "missing";
  useEditedLineFocus(line, editorRef, textFieldRef);
  const runLineChange = (change: Promise<unknown>) => {
    setError(null);
    void change.catch(setError);
  };
  useEditedLineCommands({ ...props, text, speaker, caretIndex, textFieldRef, changeLines, runLineChange });
  const speakerLabel = t({
    comment: "Name and tooltip of the field for who speaks, at a transcript line",
    message: "Sprecherkürzel",
  });
  return (
    // eslint-disable-next-line jsx-a11y/no-static-element-interactions -- hears Enter and the focus leaving from the fields inside, it is no control itself
    <div
      ref={editorRef}
      className={styles.transcriptLineEditor}
      onKeyDown={(event) => moveOnWithEnter(event, nextLineId)}
      onBlur={finishWhenFocusLeavesRow}
    >
      <TextInput
        className={styles.speaker}
        value={speaker}
        aria-label={speakerLabel}
        title={speakerLabel}
        onChange={(event) => setSpeaker(event.target.value)}
      />
      <TextArea
        ref={textFieldRef}
        className={styles.text}
        rows={1}
        value={text}
        aria-label={t({
          comment: "Name of the text field of the transcript line being edited in the room “Transkription”",
          message: "Text der Zeile",
        })}
        onChange={(event) => {
          setText(toOneParagraph(event.target.value));
          setCaretIndex(event.target.selectionStart);
        }}
        onSelect={(event) => setCaretIndex(event.currentTarget.selectionStart)}
      />
      <div className={styles.actions}>
        {error !== null && <ErrorNote error={error} />}
        <EditedLineButtons
          isOriginalMissing={isOriginalMissing}
          onDelete={() => runLineChange(deleteEditedLine(changeLines, line.id, nextLineId))}
        />
      </div>
    </div>
  );
}

/**
 * The buttons below the edited line: “Zeit hierher” and “Hier teilen”, each with what it does and its key in the
 * tooltip, and the icon button “Zeile löschen”.
 */
function EditedLineButtons(props: { isOriginalMissing: boolean; onDelete: () => void }) {
  const { t } = useLingui();
  return (
    <>
      <CommandButton
        size="sm"
        command={TRANSCRIPTION_COMMANDS.setLineTimeToPosition}
        detail={
          props.isOriginalMissing
            ? t({
                comment:
                  "Tooltip of the disabled button “Zeit hierher” at a transcript line while the recording's original file is missing",
                message: "Ohne das Original gibt es keine Stelle, die du gerade hörst.",
              })
            : t({
                comment: "Tooltip of the button “Zeit hierher” at the transcript line being edited; the key follows",
                message: "Setzt die Zeitmarke dieser Zeile auf die Stelle, die du gerade hörst",
              })
        }
      />
      <CommandButton
        size="sm"
        command={TRANSCRIPTION_COMMANDS.splitLine}
        detail={t({
          comment: "Tooltip of the button “Hier teilen” at the transcript line being edited; the key follows",
          message: "Teilt die Zeile an der Schreibmarke",
        })}
      />
      <IconButton
        size="sm"
        icon="close"
        label={t({
          comment:
            "Name of the icon button at the transcript line being edited that removes the line at once; a message with “Rückgängig” follows",
          message: "Zeile löschen",
        })}
        onClick={props.onDelete}
      />
    </>
  );
}
