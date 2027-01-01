/**
 * What the photo subject sheet offers below the field when the photo subject before shows the same or nearly the same:
 * to stack the open photo with it, or to copy its description.
 */
import { Trans, useLingui } from "@lingui/react/macro";
import type { SourceView } from "../../../../../shared/api/index.ts";
import { Button } from "../../../../ui/index.ts";
import { hasImageDescription } from "../../model/index.ts";
import { PreviousPhotoSubjectPreview } from "./PreviousPhotoSubjectPreview.tsx";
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
 * One group: the photo subject before in small, and below it up to two buttons, each with a sentence on what comes of
 * it. “Mit F-002 stapeln” is for the same picture once more: both count as one photo subject with one description.
 * “Beschreibung von F-002 übernehmen” is for a subject of its own with a similar text: it copies the text, and changing
 * one of the two later leaves the other as it is.
 */
export function PreviousPhotoSubjectOffers(props: PreviousPhotoSubjectOffersProps) {
  const { t } = useLingui();
  const { previousPhotoSubject, onStack, onTakeOverDescription } = props;
  const { label: previousLabel } = previousPhotoSubject;
  const isTakeOverOffered = onTakeOverDescription !== null && hasImageDescription(previousPhotoSubject);
  if (!onStack && !isTakeOverOffered) return null;
  return (
    <section
      className={styles.previousPhotoSubjectOffers}
      aria-label={t({
        comment:
          "Name of the group below the field “Bildbeschreibung” of a photo, read out only: a small picture of the photo subject before and what can be taken from it; {previousLabel}: its short label, like F-002",
        message: `Vom Motiv davor, ${previousLabel}`,
      })}
    >
      <PreviousPhotoSubjectPreview key={previousPhotoSubject.id} previousPhotoSubject={previousPhotoSubject} />
      <ul className={styles.offers}>
        {onStack && (
          <li className={styles.offer}>
            <Button size="sm" className={styles.button} disabled={props.isStackingBlocked} onClick={onStack}>
              {t({
                comment:
                  "Button below the field “Bildbeschreibung” of a photo: joins it with the photo before it, which shows the same, to a stack that counts as one photo subject; {previousLabel}: that photo's short label, like F-002",
                message: `Mit ${previousLabel} stapeln`,
              })}
            </Button>
            <small className={styles.explanation}>
              <Trans comment="Beside the button “Mit F-002 stapeln”: what it leads to. The two photos show the same and count once from then on; a subject (= “Motiv”) is what counts once">
                Macht aus beiden ein Motiv mit einer gemeinsamen Beschreibung.
              </Trans>
            </small>
          </li>
        )}
        {isTakeOverOffered && (
          <li className={styles.offer}>
            <Button size="sm" className={styles.button} onClick={onTakeOverDescription}>
              {t({
                comment:
                  "Button below the empty field “Bildbeschreibung” of a photo: copies the description of the photo before it into the field; {previousLabel}: that photo's short label, like F-002",
                message: `Beschreibung von ${previousLabel} übernehmen`,
              })}
            </Button>
            <small className={styles.explanation}>
              <Trans comment="Beside the button “Beschreibung von F-002 übernehmen”: what it leads to, in contrast to stacking, which joins the two photos; a subject (= “Motiv”) is what counts once">
                Kopiert nur den Text. Es bleiben zwei Motive.
              </Trans>
            </small>
          </li>
        )}
      </ul>
    </section>
  );
}
