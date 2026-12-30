import { Trans, useLingui } from "@lingui/react/macro";
import { IconButton } from "../../ui/index.ts";
import type { LargePictureStep } from "./largePictures.ts";
import styles from "./PicturePager.module.css";

/** Properties of `PicturePager`. */
export interface PicturePagerProps {
  /** Which picture is shown, from 0. */
  pictureIndex: number;
  pictureCount: number;
  /** Asks for the picture before or after the one shown; beyond either end the caller stays where it is. */
  onShowPicture: (step: LargePictureStep) => void;
}

/**
 * ‹ “Bild 2 von 3” › in the heading of a picture shown large (`FilePictureLightbox`). At either end the button rests
 * with `aria-disabled`, so it keeps the focus.
 */
export function PicturePager(props: PicturePagerProps) {
  const { t } = useLingui();
  const { pictureIndex, pictureCount, onShowPicture } = props;
  const pictureNumber = pictureIndex + 1;
  return (
    <div className={styles.picturePager}>
      <IconButton
        icon="chevron"
        size="sm"
        className={styles.previous}
        label={t({
          comment: "Button above a picture shown large: the picture before it, of the same diary page or photo stack",
          message: "Voriges Bild",
        })}
        keys={["←"]}
        aria-disabled={pictureIndex === 0 || undefined}
        onClick={() => onShowPicture("previous")}
      />
      <output className={styles.position}>
        <Trans comment="Between the buttons ‹ and › above a picture shown large: which of the pictures of the same diary page, photo stack or PDF scan is shown">
          Bild {pictureNumber} von {pictureCount}
        </Trans>
      </output>
      <IconButton
        icon="chevron"
        size="sm"
        className={styles.next}
        label={t({
          comment: "Button above a picture shown large: the picture after it, of the same diary page or photo stack",
          message: "Nächstes Bild",
        })}
        keys={["→"]}
        aria-disabled={pictureNumber === pictureCount || undefined}
        onClick={() => onShowPicture("next")}
      />
    </div>
  );
}
