/**
 * The sentence at the scan page while “Weiteren Rahmen ziehen” is on (`useExtraFrame`).
 */
import { Trans } from "@lingui/react/macro";
import { Icon, LinkButton } from "../../../../../ui/index.ts";
import styles from "./ExtraFrameNote.module.css";

/** Properties of `ExtraFrameNote`. */
export interface ExtraFrameNoteProps {
  /** The short label of the entry the next frame belongs to, such as “T-02 · 2”. */
  diaryEntryLabel: string;
  /**
   * “Rahmen einsetzen”: puts the further frame in with the keyboard, next to the entry's frame
   * (`getExtraDiaryEntryFrameBox`).
   */
  onPutFrame: () => void;
  /** “Abbrechen” (also Esc): the next frame drawn is a new entry again. */
  onCancel: () => void;
}

/**
 * Above the scan page, in the look of the hint “Zieh auf dem Scan einen Rahmen um den nächsten Eintrag”: says that the
 * next frame drawn belongs to the entry named, with “Rahmen einsetzen” for the keyboard (the frame is then placed next
 * to the entry's frame and is moved with the arrow keys at its flag) and “Abbrechen”. Screen readers announce the
 * sentence once when it is switched on (`useExtraFrame`).
 */
export function ExtraFrameNote(props: ExtraFrameNoteProps) {
  const { diaryEntryLabel } = props;
  return (
    <div className={styles.extraFrameNote}>
      <Icon name="plus" />
      <p>
        <Trans comment="Above the scan in the task “Tagebuch” after “Weiteren Rahmen ziehen” on the card of an entry; {diaryEntryLabel} is the entry's short label such as “T-02 · 2”. The two links after it put the frame in with the keyboard and cancel">
          Zieh auf dem Scan einen weiteren Rahmen für {diaryEntryLabel}. Esc bricht ab.
        </Trans>{" "}
        <LinkButton onClick={props.onPutFrame}>
          <Trans comment="Link in the sentence about a further frame of a diary entry: puts the frame in next to the entry's frame, to be adjusted with the arrow keys">
            Rahmen einsetzen
          </Trans>
        </LinkButton>
        {" · "}
        <LinkButton onClick={props.onCancel}>
          <Trans comment="Link in the sentence about a further frame of a diary entry: the next frame drawn is a new entry again">
            Abbrechen
          </Trans>
        </LinkButton>
      </p>
    </div>
  );
}
