/** The offer below an empty field “Bildbeschreibung”: to describe the image like the one before it. */
import { useLingui } from "@lingui/react/macro";
import type { SourceView } from "../../../../shared/api.ts";
import { Button } from "../../../ui/index.ts";
import styles from "./PreviousDescriptionOffer.module.css";

/** Properties of `PreviousDescriptionOffer`. */
export interface PreviousDescriptionOfferProps {
  /** The image before the open one; it has a description. */
  previousImage: SourceView;
  /** Puts its description into the field. */
  onTakeOver: () => void;
}

/**
 * The button “Beschreibung von F-002 übernehmen” and beside it the beginning of that text, so one sees what one takes
 * over. It copies the text: changing one of the two later leaves the other as it is.
 */
export function PreviousDescriptionOffer({ previousImage, onTakeOver }: PreviousDescriptionOfferProps) {
  const { t } = useLingui();
  const { label: previousLabel, imageDescription } = previousImage;
  return (
    <div className={styles.previousDescriptionOffer}>
      <Button size="sm" className={styles.takeOver} onClick={onTakeOver}>
        {t({
          comment:
            "Button below the empty field “Bildbeschreibung” of a photo: copies the description of the photo before it into the field; {previousLabel}: that photo's short label, like F-002",
          message: `Beschreibung von ${previousLabel} übernehmen`,
        })}
      </Button>
      <span className={styles.previousText} title={imageDescription}>
        {imageDescription}
      </span>
    </div>
  );
}
