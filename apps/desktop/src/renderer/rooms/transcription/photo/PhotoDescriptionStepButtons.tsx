/** “← Voriges Foto” and the main button “Nächstes Foto →” at the bottom of the photo sheet. */
import { useCommandInfo } from "../../../commands/index.ts";
import { Button, Kbd } from "../../../ui/index.ts";
import { TRANSCRIPTION_COMMANDS } from "../commands.ts";
import type { PhotoNeighbors } from "./photoDescriptionOrder.ts";
import styles from "./PhotoDescriptionStepButtons.module.css";

/** Properties of `PhotoDescriptionStepButtons`. */
export interface PhotoDescriptionStepButtonsProps {
  neighbors: PhotoNeighbors;
  /** Saving failed: going on waits until the text is saved. */
  isBlocked: boolean;
}

/**
 * The two buttons that lead from photo to photo, off at the first and the last one. Both run the room's commands
 * (Mod + Enter, Mod + Shift + Enter).
 */
export function PhotoDescriptionStepButtons(props: PhotoDescriptionStepButtonsProps) {
  const { previousPhoto, nextPhoto } = props.neighbors;
  const previousInfo = useCommandInfo(TRANSCRIPTION_COMMANDS.showPreviousPhoto);
  const nextInfo = useCommandInfo(TRANSCRIPTION_COMMANDS.showNextPhoto);
  return (
    <div className={styles.photoDescriptionStepButtons}>
      <Button icon="back" disabled={previousPhoto === null || props.isBlocked} onClick={previousInfo.run}>
        {previousInfo.label}
      </Button>
      <Button
        variant="primary"
        iconEnd="arrow"
        className={styles.next}
        disabled={nextPhoto === null || props.isBlocked}
        aria-keyshortcuts={nextInfo.ariaKeys}
        onClick={nextInfo.run}
      >
        {nextInfo.label}
        {nextInfo.keyParts && <Kbd className={styles.key} keys={nextInfo.keyParts} />}
      </Button>
    </div>
  );
}
