import { useLingui } from "@lingui/react/macro";
import { useEffect, useRef, useState, type FocusEvent, type KeyboardEvent, type RefObject } from "react";
import type { SourceView, TranscriptLineView } from "../../../../../shared/api/index.ts";
import { ErrorNote, useErrorToast } from "../../../../errors/index.ts";
import { useSaveBeforeWindowCloses } from "../../../../platform/index.ts";
import { CommandButton, hasModifierKey, IconButton, TextArea } from "../../../../ui/index.ts";
import { TRANSCRIPTION_COMMANDS } from "../../commands.ts";
import type { RecordingPlayer } from "../../recordingPlayer/index.ts";
import { transcription } from "../../store.ts";
import { deleteEditedTranscriptLine } from "./editedTranscriptLineActions.ts";
import {
  editTranscriptLine,
  finishTranscriptLineEdit,
  getNextCaretIndex,
  saveEditedTranscriptLineChangesSoFar,
} from "./transcriptLineEdit.ts";
import { toOneParagraph } from "../transcriptLines.ts";
import { useEditedTranscriptLineCommands } from "./useEditedTranscriptLineCommands.ts";
import { useTranscriptLineChangeFunction } from "./useTranscriptLineChangeFunction.ts";
import { useTranscriptLineDraft } from "./useTranscriptLineDraft.ts";
import { TranscriptLineSpeakerInput } from "./TranscriptLineSpeakerInput.tsx";
import styles from "./TranscriptLineEditor.module.css";

/** Properties of `TranscriptLineEditor`. */
export interface TranscriptLineEditorProps {
  sessionId: string;
  /** The open recording. */
  source: SourceView;
  /** The line being edited. */
  transcriptLine: TranscriptLineView;
  player: RecordingPlayer;
  /** Id of the recording's next line, which Enter moves on to; `null` after the last. */
  nextTranscriptLineId: string | null;
  /** Time mark of the recording's next line, in ms from the start of the file; `null` after the last. */
  nextAtMediaMs: number | null;
}

/** A dialog that is open over the room. */
const OPEN_DIALOG_SELECTOR = "dialog[open]";

/**
 * The fields and buttons of the transcript line being edited (“Zeile in Arbeit”), in the place of its speaker and
 * text: the speaker label, the text with the cursor where the line was clicked, and below them “Zeit hierher” (sets
 * the time mark to the point heard), “Hier teilen” (splits at the cursor) and “Zeile löschen”. What changed is stored
 * as the line is left (Esc, Enter, Alt + arrow, a click elsewhere) and, with the line staying in work, as the window
 * goes to the background or a dialog opens over the room; the time mark never changes by itself, and the playback does
 * not jump. Attaches the commands of the edited line while it is open. Only for the one line whose id the room's store
 * names as edited.
 */
export function TranscriptLineEditor(props: TranscriptLineEditorProps) {
  const { t } = useLingui();
  const { transcriptLine, source, nextTranscriptLineId } = props;
  const changeTranscriptLines = useTranscriptLineChangeFunction(props.sessionId);
  const { speaker, setSpeaker, text, setText, error, setError } = useTranscriptLineDraft(
    props.sessionId,
    source,
    transcriptLine,
    changeTranscriptLines,
  );
  const [caretIndex, setCaretIndex] = useState(() => getNextCaretIndex(transcriptLine.id) ?? text.length);
  const editorRef = useRef<HTMLDivElement>(null);
  const textFieldRef = useRef<HTMLTextAreaElement>(null);
  useEditedTranscriptLineFocus(transcriptLine, editorRef, textFieldRef);
  useSaveBeforeWindowCloses(() => editTranscriptLine(null));
  const runTranscriptLineChange = useRunTranscriptLineChangeFunction(transcriptLine.id, setError);
  useEditedTranscriptLineCommands({
    ...props,
    text,
    speaker,
    caretIndex,
    textFieldRef,
    changeTranscriptLines,
    runTranscriptLineChange,
  });
  return (
    // eslint-disable-next-line jsx-a11y/no-static-element-interactions -- listens to Enter and the focus leaving from the fields inside, it is no control itself
    <div
      ref={editorRef}
      className={styles.transcriptLineEditor}
      onKeyDown={(event) => moveOnWithEnter(event, nextTranscriptLineId)}
      onBlur={finishWhenFocusLeavesRow}
    >
      <TranscriptLineSpeakerInput className={styles.speaker} speaker={speaker} setSpeaker={setSpeaker} />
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
      <EditedTranscriptLineButtons
        error={error}
        isOriginalMissing={source.file === "missing"}
        onDelete={() =>
          runTranscriptLineChange(
            deleteEditedTranscriptLine(changeTranscriptLines, transcriptLine.id, nextTranscriptLineId),
          )
        }
      />
    </div>
  );
}

/**
 * Why the last change failed, if it did, and the buttons below the edited line: “Zeit hierher” and “Hier teilen”, each
 * with what it does (and its key, if it has one) in the tooltip, and the icon button “Zeile löschen”.
 */
function EditedTranscriptLineButtons(props: { error: unknown; isOriginalMissing: boolean; onDelete: () => void }) {
  const { t } = useLingui();
  return (
    <div className={styles.actions}>
      {props.error !== null && <ErrorNote error={props.error} />}
      <CommandButton
        size="sm"
        command={TRANSCRIPTION_COMMANDS.setTranscriptLineTimeToPosition}
        detail={
          props.isOriginalMissing
            ? t({
                comment:
                  "Tooltip of the disabled button “Zeit hierher” at a transcript line while the recording's original file is missing",
                message: "Ohne das Original gibt es keine Stelle, die du gerade hörst.",
              })
            : t({
                comment: "Tooltip of the button “Zeit hierher” at the transcript line being edited",
                message: "Setzt die Zeitmarke dieser Zeile auf die Stelle, die du gerade hörst",
              })
        }
      />
      <CommandButton
        size="sm"
        command={TRANSCRIPTION_COMMANDS.splitTranscriptLine}
        detail={t({
          comment: "Tooltip of the button “Hier teilen” at the transcript line being edited; the key follows",
          message: "Teilt die Zeile an der Schreibmarke",
        })}
      />
      <IconButton
        size="sm"
        icon="trash"
        label={t({
          comment:
            "Name of the icon button at the transcript line being edited that removes the line at once; a message with “Rückgängig” follows",
          message: "Zeile löschen",
        })}
        onClick={props.onDelete}
      />
    </div>
  );
}

/** Keeps the keyboard focus in the text of the edited line: as it is taken up, and when the row moves in the list. */
function useEditedTranscriptLineFocus(
  transcriptLine: TranscriptLineView,
  editorRef: RefObject<HTMLElement | null>,
  textFieldRef: RefObject<HTMLTextAreaElement | null>,
): void {
  // Syncs the keyboard focus with the line taken up: into its text, the cursor where the line was clicked (at the end
  // by keyboard).
  useEffect(() => {
    const startCaretIndex = getNextCaretIndex(transcriptLine.id) ?? textFieldRef.current?.value.length ?? 0;
    textFieldRef.current?.focus();
    textFieldRef.current?.setSelectionRange(startCaretIndex, startCaretIndex);
  }, [transcriptLine.id, textFieldRef]);
  // Syncs the keyboard focus with the row's place in the list: “Zeit hierher” moves the row, and a moved element can
  // lose the focus it had.
  useEffect(() => {
    if (!editorRef.current?.contains(document.activeElement)) textFieldRef.current?.focus();
  }, [transcriptLine.atMediaMs, editorRef, textFieldRef]);
}

/**
 * Gives the function that runs a change of the edited line and says why it failed: at the line, or once it was left in
 * a message.
 */
function useRunTranscriptLineChangeFunction(
  transcriptLineId: string,
  setError: (error: unknown) => void,
): (change: Promise<unknown>) => void {
  const showErrorToast = useErrorToast();
  return (change) => {
    setError(null);
    void change.catch((changeError: unknown) =>
      transcription.get().editedTranscriptLineId === transcriptLineId
        ? setError(changeError)
        : showErrorToast(changeError),
    );
  };
}

/** Enter in one of the line's fields moves on to the next line, after the last one into the row for new lines. */
function moveOnWithEnter(event: KeyboardEvent<HTMLElement>, nextTranscriptLineId: string | null): void {
  const isInField = event.target instanceof HTMLTextAreaElement || event.target instanceof HTMLInputElement;
  if (!isInField || event.key !== "Enter") return;
  if (hasModifierKey(event)) return;
  event.preventDefault();
  // Enter that confirms a composed character (IME) is not Enter on the line.
  if (event.nativeEvent.isComposing) return;
  if (nextTranscriptLineId) editTranscriptLine(nextTranscriptLineId);
  else finishTranscriptLineEdit();
}

/**
 * A click elsewhere finishes the line: the focus left the row, and not because the window lost it. A window in the
 * background keeps the line in work and stores what it holds (`useSavingEditedTranscriptLineWhenWindowLeaves`). So does
 * a dialog that opens over the room, such as the video in the lightbox by a double click: closing, it gives the focus back
 * to the field it came from.
 */
function finishWhenFocusLeavesRow(event: FocusEvent<HTMLElement>): void {
  // The row's time is a button too: pressing it moves the playback and keeps the line in work.
  if (event.currentTarget.closest("li")?.contains(event.relatedTarget) || !document.hasFocus()) return;
  if (event.relatedTarget?.closest(OPEN_DIALOG_SELECTOR)) return saveEditedTranscriptLineChangesSoFar();
  editTranscriptLine(null);
}
