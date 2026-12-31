import { Trans } from "@lingui/react/macro";
import { use, type ReactNode } from "react";
import { useKeyLabelParts } from "../../commands/index.ts";
import { Kbd } from "../textParts/index.ts";
import { IsLightboxMagnifierOnContext } from "./lightboxMagnifier.ts";
import styles from "./LightboxKeyHints.module.css";

/** A key of the lightbox and what it does there. */
export interface LightboxKeyHint {
  /** The keys as printed, each in its own box: `["←", "→"]`. */
  keyLabels: readonly string[];
  /** What the keys do, in a word or two: “Blättern”. */
  actionText: ReactNode;
}

/**
 * The line of keys at the end of the footer of a `Lightbox`, as below the transcript: each key and what it does, and
 * last Esc, which ends the magnifier while it is on (“Lupe beenden”) and closes the lightbox otherwise
 * (“Schließen”). Only inside the `footer` of a `Lightbox`.
 */
export function LightboxKeyHints(props: { keyHints?: readonly LightboxKeyHint[] }) {
  const isMagnifierOn = use(IsLightboxMagnifierOnContext);
  const escapeKeyLabels = useKeyLabelParts("Escape");
  return (
    <ul className={styles.lightboxKeyHints}>
      {props.keyHints?.map((keyHint) => (
        <li key={keyHint.keyLabels.join(" ")} className={styles.keyHint}>
          <Kbd keys={keyHint.keyLabels} />
          {keyHint.actionText}
        </li>
      ))}
      <li className={styles.keyHint}>
        <Kbd keys={escapeKeyLabels} />
        {isMagnifierOn ? (
          <Trans comment="In the line of keys below a picture in the lightbox, after the key Esc, while the magnifier is on: Esc switches the magnifier off and leaves the picture open">
            Lupe beenden
          </Trans>
        ) : (
          <Trans comment="In the line of keys below a picture or video in the lightbox, after the key Esc: Esc closes the lightbox">
            Schließen
          </Trans>
        )}
      </li>
    </ul>
  );
}
