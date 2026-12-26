/**
 * What the photo subject sheet offers below the field when the photo subject before shows the same or nearly the same:
 * to stack the open photo with it, or to copy its description.
 */
import { Trans, useLingui } from "@lingui/react/macro";
import type { SourceView } from "../../../../shared/api.ts";
import { Button } from "../../../ui/index.ts";
import { hasImageDescription } from "./photoSubjectOrder.ts";
import styles from "./PreviousPhotoSubjectOffers.module.css";

/** Properties of `PreviousPhotoSubjectOffers`. */
export interface PreviousPhotoSubjectOffersProps {
  /** The photo subject before the open one. */
  previousPhotoSubject: SourceView;
  /** Stacks the open photo with it; `null` where that is not offered. */
  onStack: (() => void) | null;
  /** Saving failed or a change is under way: stacking waits. */
  isStackingBlocked: boolean;
  /** Puts its description into the field; `null` while the field holds a text. */
  onTakeOverDescription: (() => void) | null;
}

/**
 * Up to two buttons, each with a few words beside it. “Mit F-002 stapeln” is for the same picture once more: both count
 * as one photo subject with one description. “Beschreibung von F-002 übernehmen” is for a subject of its own with a
 * similar text: it copies the text, and changing one of the two later leaves the other as it is.
 */
export function PreviousPhotoSubjectOffers(props: PreviousPhotoSubjectOffersProps) {
  const { t } = useLingui();
  const { previousPhotoSubject, onStack, onTakeOverDescription } = props;
  const { label: previousLabel, imageDescription } = previousPhotoSubject;
  const isTakeOverOffered = onTakeOverDescription !== null && hasImageDescription(previousPhotoSubject);
  if (!onStack && !isTakeOverOffered) return null;
  return (
    <div className={styles.previousPhotoSubjectOffers}>
      {onStack && (
        <div className={styles.offer}>
          <Button size="sm" className={styles.button} disabled={props.isStackingBlocked} onClick={onStack}>
            {t({
              comment:
                "Button below the field “Bildbeschreibung” of a photo: joins it with the photo before it, which shows the same, to a stack that counts as one photo subject; {previousLabel}: that photo's short label, like F-002",
              message: `Mit ${previousLabel} stapeln`,
            })}
          </Button>
          <small className={styles.explanation}>
            <Trans comment="Beside the button “Mit F-002 stapeln”: when to use it, and what it leads to; a subject (= “Motiv”) is what counts once">
              zeigt dasselbe: ein Motiv, eine Beschreibung
            </Trans>
          </small>
        </div>
      )}
      {isTakeOverOffered && (
        <div className={styles.offer}>
          <Button size="sm" className={styles.button} onClick={onTakeOverDescription}>
            {t({
              comment:
                "Button below the empty field “Bildbeschreibung” of a photo: copies the description of the photo before it into the field; {previousLabel}: that photo's short label, like F-002",
              message: `Beschreibung von ${previousLabel} übernehmen`,
            })}
          </Button>
          <small className={styles.explanation} title={imageDescription}>
            {imageDescription}
          </small>
        </div>
      )}
    </div>
  );
}
