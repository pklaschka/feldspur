/** “← Voriges Motiv” and the main button “Nächstes Motiv →” at the bottom of the photo subject sheet. */
import { useCommandInfo } from "../../../commands/index.ts";
import { Button, Kbd } from "../../../ui/index.ts";
import { TRANSCRIPTION_COMMANDS } from "../commands.ts";
import type { PhotoSubjectNeighbours } from "./photoSubjectOrder.ts";
import styles from "./PhotoSubjectStepButtons.module.css";

/** Properties of `PhotoSubjectStepButtons`. */
export interface PhotoSubjectStepButtonsProps {
  neighbours: PhotoSubjectNeighbours;
  /** Saving failed: going on waits until the text is saved. */
  isBlocked: boolean;
}

/**
 * The two buttons that lead from subject to subject, off at the first and the last one. Both run the room's commands
 * (Mod + Enter, Mod + Shift + Enter).
 */
export function PhotoSubjectStepButtons(props: PhotoSubjectStepButtonsProps) {
  const { previousPhotoSubject, nextPhotoSubject } = props.neighbours;
  const previousInfo = useCommandInfo(TRANSCRIPTION_COMMANDS.showPreviousPhotoSubject);
  const nextInfo = useCommandInfo(TRANSCRIPTION_COMMANDS.showNextPhotoSubject);
  return (
    <div className={styles.photoSubjectStepButtons}>
      <Button icon="back" disabled={previousPhotoSubject === null || props.isBlocked} onClick={previousInfo.run}>
        {previousInfo.label}
      </Button>
      <Button
        variant="primary"
        iconEnd="arrow"
        className={styles.next}
        disabled={nextPhotoSubject === null || props.isBlocked}
        aria-keyshortcuts={nextInfo.ariaKeys}
        onClick={nextInfo.run}
      >
        {nextInfo.label}
        {nextInfo.keyParts && <Kbd className={styles.key} keys={nextInfo.keyParts} />}
      </Button>
    </div>
  );
}
