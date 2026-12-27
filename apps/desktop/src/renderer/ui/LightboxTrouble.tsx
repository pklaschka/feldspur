import type { ReactNode } from "react";
import { Icon } from "./Icon.tsx";
import styles from "./LightboxTrouble.module.css";

/** Properties of `LightboxTrouble`. */
export interface LightboxTroubleProps {
  /** What does not work, as one sentence: “C0002.MP4 lässt sich nicht abspielen.” */
  heading: ReactNode;
  /** Why, and what is not lost, if the app knows; nothing otherwise. */
  children?: ReactNode;
  /** Buttons that lead on: “Erneut laden”, “Originale suchen…”. */
  actions?: ReactNode;
}

/**
 * What a `Lightbox` shows in the place of a picture or video that cannot be shown: a warning sign, the sentence that
 * says what does not work, below it what the app knows about it and the ways on. Stands in the middle of the stage as
 * the lightbox's `children`. Said to screen readers when it appears (`role="alert"`), since the picture they were
 * told about is not there.
 */
export function LightboxTrouble(props: LightboxTroubleProps) {
  return (
    <div className={styles.lightboxTrouble} role="alert">
      <Icon name="warning" className={styles.sign} />
      <p className={styles.heading}>{props.heading}</p>
      {props.children !== undefined && <p className={styles.explanation}>{props.children}</p>}
      {props.actions !== undefined && <div className={styles.actions}>{props.actions}</div>}
    </div>
  );
}
