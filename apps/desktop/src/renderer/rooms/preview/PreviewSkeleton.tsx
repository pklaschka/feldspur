/**
 * The placeholder of the room “Vorschau” while the session's preview is being built: muted surfaces in the shape of
 * what comes (picture, playback bar and time line on the left, the session transcript on the right).
 */
import styles from "./PreviewSkeleton.module.css";

/**
 * Takes the place of the embedded viewer until the first preview of the session has arrived: a picture in the montage's
 * aspect ratio, a bar and a sheet on the left, a sheet on the right. It shows no text; the room tells screen readers
 * what it stands for (`PreviewProgressStatus` in `Room.tsx`).
 */
export function PreviewSkeleton() {
  return (
    <div className={styles.previewSkeleton}>
      <div className={styles.montageColumn}>
        <div className={styles.picture} />
        <div className={styles.playbackBar} />
        <div className={styles.sheet} />
      </div>
      <div className={styles.sheet} />
    </div>
  );
}
