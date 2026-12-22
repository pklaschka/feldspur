/**
 * The placeholder of the room “Vorschau” while the session's preview is being built: muted surfaces in the shape of
 * what comes (picture, playback bar and time line on the left, the session transcript on the right).
 */
import { useLingui } from "@lingui/react/macro";
import styles from "./PreviewSkeleton.module.css";

/**
 * Stands in the place of the embedded viewer until the first preview of the session has arrived: a picture in the
 * montage's aspect ratio, a bar and a sheet on the left, a sheet on the right. It shows no text; screen readers hear
 * “Die Vorschau wird aufgebaut.” once.
 */
export function PreviewSkeleton() {
  const { t } = useLingui();
  return (
    <div
      className={styles.previewSkeleton}
      role="status"
      aria-label={t({
        comment: "Room “Vorschau”, read out only, while the preview of the session is being built",
        message: "Die Vorschau wird aufgebaut.",
      })}
    >
      <div className={styles.montageColumn}>
        <div className={styles.picture} />
        <div className={styles.playbackBar} />
        <div className={styles.sheet} />
      </div>
      <div className={styles.sheet} />
    </div>
  );
}
