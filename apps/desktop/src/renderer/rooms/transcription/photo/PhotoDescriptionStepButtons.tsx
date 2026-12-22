/** “← Voriges Foto” and the main button “Nächstes Foto →” at the bottom of the photo sheet. */
import { useLingui } from "@lingui/react/macro";
import { useCommandInfo } from "../../../commands/index.ts";
import { Button, Kbd } from "../../../ui/index.ts";
import { TRANSCRIPTION_COMMANDS } from "../commands.ts";
import type { PhotoImageNeighbors, PhotoImagePlace } from "./photoDescriptionOrder.ts";
import styles from "./PhotoDescriptionStepButtons.module.css";

/** Properties of `PhotoDescriptionStepButtons`. */
export interface PhotoDescriptionStepButtonsProps {
  openPlace: PhotoImagePlace;
  neighbors: PhotoImageNeighbors;
  /** Saving failed: going on waits until the text is saved. */
  isBlocked: boolean;
}

/**
 * The two buttons that lead from photo to photo, off at the first and the last one. Both run the room's commands
 * (Mod + Enter, Mod + Shift + Enter). Within a photo of several images they read “Nächstes Bild” and “Voriges Bild”.
 */
export function PhotoDescriptionStepButtons(props: PhotoDescriptionStepButtonsProps) {
  const { t } = useLingui();
  const { previousPlace, nextPlace } = props.neighbors;
  const photoId = props.openPlace.photo.id;
  const previousInfo = useCommandInfo(TRANSCRIPTION_COMMANDS.showPreviousPhoto);
  const nextInfo = useCommandInfo(TRANSCRIPTION_COMMANDS.showNextPhoto);
  return (
    <div className={styles.photoDescriptionStepButtons}>
      <Button icon="back" disabled={previousPlace === null || props.isBlocked} onClick={previousInfo.run}>
        {previousPlace?.photo.id === photoId
          ? t({
              comment: "Button of the photo sheet: stores the text and goes back to the image before of the same photo",
              message: "Voriges Bild",
            })
          : previousInfo.label}
      </Button>
      <Button
        variant="primary"
        iconEnd="arrow"
        className={styles.next}
        disabled={nextPlace === null || props.isBlocked}
        aria-keyshortcuts={nextInfo.ariaKeys}
        onClick={nextInfo.run}
      >
        {nextPlace?.photo.id === photoId
          ? t({
              comment:
                "Main button of the photo sheet: stores the text and goes on to the next image of the same photo",
              message: "Nächstes Bild",
            })
          : nextInfo.label}
        {nextInfo.keyParts && <Kbd className={styles.key} keys={nextInfo.keyParts} />}
      </Button>
    </div>
  );
}
