import { useLingui } from "@lingui/react/macro";
import { useEffect, useRef, type KeyboardEvent, type ReactNode, type Ref } from "react";
import type { SourceView } from "../../../../shared/api.ts";
import { TextArea } from "../../../ui/index.ts";
import type { RecordingPlayer } from "../recording/recordingPlayer.ts";
import type { SourceNoteDraft } from "./newSourceNoteDrafts.ts";
import { SourceNoteRangeFields } from "./SourceNoteRangeFields.tsx";
import styles from "./SourceNoteFields.module.css";

/** Properties of `SourceNoteFields`. */
interface SourceNoteFieldsProps {
  source: SourceView;
  player: RecordingPlayer;
  draft: SourceNoteDraft;
  onDraftChange: (draft: SourceNoteDraft) => void;
  /** Enter in the text field. */
  onSubmit: () => void;
  /** Esc in the text field. */
  onCancel: () => void;
  /** The text field takes the focus as it appears. */
  takesFocus: boolean;
  textFieldRef?: Ref<HTMLTextAreaElement>;
  /** The buttons at the end of the row with the range. */
  children: ReactNode;
}

/**
 * The fields of a note, new or being changed: its text, and below it the time range. In the text field Enter stores
 * and Esc gives up; there Esc does not reach the playback. On the buttons Esc plays and pauses as everywhere in the
 * room, so a range can be set by ear without the mouse.
 */
export function SourceNoteFields({ textFieldRef, ...props }: SourceNoteFieldsProps) {
  const { t } = useLingui();
  const { draft, takesFocus } = props;
  const fieldsRef = useRef<HTMLDivElement>(null);
  // Syncs the scroll position with fields that just opened: the focus alone shows only the text, not the buttons below.
  useEffect(() => {
    if (takesFocus) fieldsRef.current?.scrollIntoView({ block: "nearest" });
  }, [takesFocus]);
  const handleKeys = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    // Enter and Esc that end a composed character (Japanese, Chinese) belong to the composition.
    if (event.nativeEvent.isComposing) return;
    if (event.key !== "Enter" && event.key !== "Escape") return;
    if (event.key === "Escape") event.stopPropagation();
    event.preventDefault();
    if (event.key === "Enter") props.onSubmit();
    else props.onCancel();
  };
  return (
    <div ref={fieldsRef} className={styles.sourceNoteFields}>
      <TextArea
        ref={textFieldRef}
        // eslint-disable-next-line jsx-a11y/no-autofocus -- the field appears because the user asked for it
        autoFocus={takesFocus}
        className={styles.text}
        aria-label={t({
          comment: "Name of the text field of a work note on a recording, read out only",
          message: "Text der Notiz",
        })}
        value={draft.text}
        onChange={(event) => props.onDraftChange({ ...draft, text: event.target.value })}
        onKeyDown={handleKeys}
      />
      <SourceNoteRangeFields
        source={props.source}
        player={props.player}
        sourceNoteRange={draft}
        onSourceNoteRangeChange={(sourceNoteRange) => props.onDraftChange({ ...draft, ...sourceNoteRange })}
      />
      <div className={styles.actions}>{props.children}</div>
    </div>
  );
}
