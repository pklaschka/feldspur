import { useLingui } from "@lingui/react/macro";
import { useRef, type KeyboardEvent } from "react";
import type { SourceView } from "../../../../shared/api.ts";
import { announce } from "../../../ui/index.ts";
import type { RecordingPlayer } from "../recording/recordingPlayer.ts";
import { useRecordingPlayerValue } from "../recording/useRecordingPlayerValue.ts";
import { transcription, type NewTranscriptLineDraft } from "../store.ts";
import { formatTranscriptLineTime } from "./transcriptLines.ts";
import {
  EMPTY_NEW_TRANSCRIPT_LINE_DRAFT,
  getNewTranscriptLine,
  getNewTranscriptLineDraftAfterTranscriptLine,
  getNewTranscriptLineDraftWithSpeakerReturned,
  getNewTranscriptLineDraftWithText,
  type MovedSpeaker,
  type NewTranscriptLine,
} from "./newTranscriptLineDraft.ts";

/** What `useNewTranscriptLineTyping` gives the row for a new line. */
export interface NewTranscriptLineTyping {
  /** The draft of the open recording, from the room's store. */
  newTranscriptLineDraft: NewTranscriptLineDraft;
  /** The time the line will get, as text: the point heard, frozen once something is typed. */
  transcriptLineTime: string;
  setSpeaker: (speaker: string) => void;
  /** The text field changed: freezes the time with the first character, moves a label typed in front. */
  changeText: (typedText: string) => void;
  /** Creates the line from the draft and empties the text; does nothing without text. */
  createTranscriptLine: () => void;
  /** Enter creates the line; Backspace right behind a label that has just moved brings it back into the text. */
  handleTextKeyDown: (event: KeyboardEvent<HTMLTextAreaElement>) => void;
}

/** The draft of a recording's new line in the room's store, and the function that replaces it. */
function useNewTranscriptLineDraft(sourceId: string) {
  const newTranscriptLineDraft =
    transcription.useValue((state) => state.newTranscriptLineDraftBySourceId[sourceId]) ??
    EMPTY_NEW_TRANSCRIPT_LINE_DRAFT;
  const setNewTranscriptLineDraft = (changedDraft: NewTranscriptLineDraft) =>
    transcription.send({ type: "setNewTranscriptLineDraft", sourceId, newTranscriptLineDraft: changedDraft });
  return { newTranscriptLineDraft, setNewTranscriptLineDraft };
}

/** Reads out that a speaker label typed in front of the text moved into its own field. */
function useAnnounceMovedSpeakerFunction(): (speaker: string) => void {
  const { t } = useLingui();
  return (speaker) =>
    announce(
      t({
        comment:
          "Read out when a speaker label typed in front of a new transcript line (“B1: ”) moved into the speaker field; {speaker}: the label",
        message: `Sprecher ${speaker}`,
      }),
    );
}

/**
 * The typing in the row for a new line (`NewTranscriptLineRow`): reads and writes the draft of the open recording in
 * the room's store with the rules of `newTranscriptLineDraft.ts`, and reads the point heard from the player at the
 * moment of each key press (the row is not redrawn with the playback, only when the shown second changes).
 */
export function useNewTranscriptLineTyping(props: {
  source: SourceView;
  player: RecordingPlayer;
  onCreateTranscriptLine: (newTranscriptLine: NewTranscriptLine) => void;
}): NewTranscriptLineTyping {
  const { source, player } = props;
  const announceMovedSpeaker = useAnnounceMovedSpeakerFunction();
  const { newTranscriptLineDraft, setNewTranscriptLineDraft } = useNewTranscriptLineDraft(source.id);
  const frozenAtMediaMs = newTranscriptLineDraft.atMediaMs;
  const transcriptLineTime = useRecordingPlayerValue(player, (snapshot) =>
    formatTranscriptLineTime(source, frozenAtMediaMs ?? snapshot.positionMediaMs),
  );
  // The label that moved into the speaker field with the last key press: Backspace right after brings it back.
  const movedSpeakerRef = useRef<MovedSpeaker | null>(null);

  const changeText = (typedText: string) => {
    const changed = getNewTranscriptLineDraftWithText(
      newTranscriptLineDraft,
      typedText,
      player.getSnapshot().positionMediaMs,
    );
    movedSpeakerRef.current = changed.movedSpeaker;
    setNewTranscriptLineDraft(changed.newTranscriptLineDraft);
    if (changed.movedSpeaker) announceMovedSpeaker(changed.movedSpeaker.speaker);
  };
  const createTranscriptLine = () => {
    const newTranscriptLine = getNewTranscriptLine(newTranscriptLineDraft, player.getSnapshot().positionMediaMs);
    if (!newTranscriptLine) return;
    movedSpeakerRef.current = null;
    setNewTranscriptLineDraft(
      getNewTranscriptLineDraftAfterTranscriptLine({ ...newTranscriptLineDraft, speaker: newTranscriptLine.speaker }),
    );
    props.onCreateTranscriptLine(newTranscriptLine);
  };
  const handleTextKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    const hasModifier = event.shiftKey || event.ctrlKey || event.metaKey || event.altKey;
    if (event.key === "Enter" && !hasModifier) {
      event.preventDefault();
      // Enter that confirms a composed character (IME) does not create the line.
      if (!event.nativeEvent.isComposing) createTranscriptLine();
      return;
    }
    const movedSpeaker = movedSpeakerRef.current;
    const isAtTextStart = event.currentTarget.selectionStart === 0 && event.currentTarget.selectionEnd === 0;
    if (event.key === "Backspace" && movedSpeaker && isAtTextStart) {
      event.preventDefault();
      movedSpeakerRef.current = null;
      setNewTranscriptLineDraft(getNewTranscriptLineDraftWithSpeakerReturned(newTranscriptLineDraft, movedSpeaker));
    }
  };
  const setSpeaker = (speaker: string) => setNewTranscriptLineDraft({ ...newTranscriptLineDraft, speaker });
  return {
    newTranscriptLineDraft,
    transcriptLineTime,
    setSpeaker,
    changeText,
    createTranscriptLine,
    handleTextKeyDown,
  };
}
