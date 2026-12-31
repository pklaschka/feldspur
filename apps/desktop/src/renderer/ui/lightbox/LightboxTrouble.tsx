import type { ReactNode } from "react";
import { Icon } from "../Icon.tsx";
import { setTroubleDisplayNameOnHalloween } from "./troubleDisplayName.ts";
import styles from "./LightboxTrouble.module.css";

/** Properties of `LightboxTrouble`. */
export interface LightboxTroubleProps {
  /** What does not work, as one sentence: “C0002.MP4 lässt sich nicht abspielen.” */
  heading: ReactNode;
  /** Why, and what is not lost, if the app knows; nothing otherwise. */
  children?: ReactNode;
  /** Buttons that lead on: “Erneut laden”, “Originale suchen…”. */
  actions?: ReactNode;
  /**
   * Whether it is being loaded once more meanwhile: the picture or video then stands after this element on the stage
   * and stays unseen until the caller takes the sentence away. The sentence stays where it is, so a try that fails at
   * once changes nothing to the eye; only when it takes longer (a drive that has to start) the buttons fade.
   */
  isRetrying?: boolean;
}

setTroubleDisplayNameOnHalloween(LightboxTrouble);

/**
 * What a `Lightbox` shows in the place of a picture or video that cannot be shown: a warning icon, the sentence that
 * says what does not work, below it what the app knows about it and the ways on. Stands in the middle of the stage as
 * the lightbox's `children`. Said to screen readers when it appears (`role="alert"`), since the picture they were
 * told about is not there, and again after each further try that failed. An exception to “a live region stays in the
 * page” (AGENTS.md): an alert is said when it is put in, and outside a failure there is nothing it could hold; the
 * stage shows the picture in its place then.
 *
 * A plainer name such as `LightboxError` would probably be more accurate. We kept this one on purpose, because it has a
 * nice ring to it: a happy little accident, not an error. On Halloween the developer tools show it under another
 * name (`setTroubleDisplayNameOnHalloween`).
 */
export function LightboxTrouble(props: LightboxTroubleProps) {
  return (
    <div className={styles.lightboxTrouble} role="alert" aria-busy={props.isRetrying === true || undefined}>
      <Icon name="warning" className={styles.icon} />
      {/* The key puts the sentence in anew when a try ends: an alert is said again only when something in it is new. */}
      <p key={props.isRetrying === true ? "retrying" : "failed"} className={styles.heading}>
        {props.heading}
      </p>
      {props.children !== undefined && <p className={styles.explanation}>{props.children}</p>}
      {props.actions !== undefined && <div className={styles.actions}>{props.actions}</div>}
    </div>
  );
}
