import { useLingui } from "@lingui/react/macro";
import { useRef, type KeyboardEvent } from "react";
import type { SourceView } from "../../../../shared/api.ts";
import { announce } from "../../../ui/index.ts";
import type { RecordingPlayer } from "../recording/recordingPlayer.ts";
import { useRecordingPlayerValue } from "../recording/useRecordingPlayerValue.ts";
import { transcription, type NewLineDraft } from "../store.ts";
import { formatLineTime } from "./lines.ts";
import {
  EMPTY_NEW_LINE_DRAFT,
  getNewLine,
  getNewLineDraftAfterLine,
  getNewLineDraftWithSpeakerReturned,
  getNewLineDraftWithText,
  type MovedSpeaker,
  type NewLine,
} from "./newLineDraft.ts";

/** What `useNewLineTyping` gives the row for a new line. */
export interface NewLineTyping {
  /** The draft of the open recording, from the room's store. */
  newLineDraft: NewLineDraft;
  /** The time the line will get, as text: the point heard, frozen once something is typed. */
  lineTime: string;
  setSpeaker: (speaker: string) => void;
  /** The text field changed: freezes the time with the first character, moves a label typed in front. */
  changeText: (typedText: string) => void;
  /** Creates the line from the draft and empties the text; does nothing without text. */
  createLine: () => void;
  /** Enter creates the line; Backspace right behind a label that has just moved brings it back into the text. */
  handleTextKeyDown: (event: KeyboardEvent<HTMLTextAreaElement>) => void;
}

/**
 * The typing in the row for a new line (`NewLineRow`): reads and writes the draft of the open recording in the room's
 * store with the rules of `newLineDraft.ts`, and reads the point heard from the player at the moment of each key
 * press (the row is not redrawn with the playback, only when the shown second changes).
 */
export function useNewLineTyping(props: {
  source: SourceView;
  player: RecordingPlayer;
  onCreateLine: (newLine: NewLine) => void;
}): NewLineTyping {
  const { t } = useLingui();
  const { source, player } = props;
  const newLineDraft =
    transcription.useValue((state) => state.newLineDraftBySourceId[source.id]) ?? EMPTY_NEW_LINE_DRAFT;
  const frozenAtMediaMs = newLineDraft.atMediaMs;
  const lineTime = useRecordingPlayerValue(player, (snapshot) =>
    formatLineTime(source, frozenAtMediaMs ?? snapshot.positionMediaMs),
  );
  // The label that moved into the speaker field with the last key press: Backspace right after brings it back.
  const movedSpeakerRef = useRef<MovedSpeaker | null>(null);
  const setNewLineDraft = (changedDraft: NewLineDraft) =>
    transcription.send({ type: "setNewLineDraft", sourceId: source.id, newLineDraft: changedDraft });

  const changeText = (typedText: string) => {
    const changed = getNewLineDraftWithText(newLineDraft, typedText, player.getSnapshot().positionMediaMs);
    movedSpeakerRef.current = changed.movedSpeaker;
    setNewLineDraft(changed.newLineDraft);
    if (changed.movedSpeaker) {
      const { speaker } = changed.movedSpeaker;
      announce(
        t({
          comment:
            "Read out when a speaker label typed in front of a new transcript line (“B1: ”) moved into the speaker field; {speaker}: the label",
          message: `Sprecher ${speaker}`,
        }),
      );
    }
  };
  const createLine = () => {
    const newLine = getNewLine(newLineDraft, player.getSnapshot().positionMediaMs);
    if (!newLine) return;
    movedSpeakerRef.current = null;
    setNewLineDraft(getNewLineDraftAfterLine({ ...newLineDraft, speaker: newLine.speaker }));
    props.onCreateLine(newLine);
  };
  const handleTextKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    const hasModifier = event.shiftKey || event.ctrlKey || event.metaKey || event.altKey;
    if (event.key === "Enter" && !hasModifier) {
      event.preventDefault();
      // Enter that confirms a composed character (IME) does not create the line.
      if (!event.nativeEvent.isComposing) createLine();
      return;
    }
    const movedSpeaker = movedSpeakerRef.current;
    const isAtTextStart = event.currentTarget.selectionStart === 0 && event.currentTarget.selectionEnd === 0;
    if (event.key === "Backspace" && movedSpeaker && isAtTextStart) {
      event.preventDefault();
      movedSpeakerRef.current = null;
      setNewLineDraft(getNewLineDraftWithSpeakerReturned(newLineDraft, movedSpeaker));
    }
  };
  const setSpeaker = (speaker: string) => setNewLineDraft({ ...newLineDraft, speaker });
  return { newLineDraft, lineTime, setSpeaker, changeText, createLine, handleTextKeyDown };
}
