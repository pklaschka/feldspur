/** What the photo sheet can do with a further image of a stack: put it on top, or take it out. */
import { Trans } from "@lingui/react/macro";
import { Button } from "../../../ui/index.ts";
import styles from "./PhotoStackImageActions.module.css";

/** Properties of `PhotoStackImageActions`. */
export interface PhotoStackImageActionsProps {
  /** Saving failed or a change is under way: the buttons wait. */
  isBlocked: boolean;
  onPutOnTop: () => void;
  onTakeOut: () => void;
}

/** The two buttons beside the tiles, for the image shown; the one on top already has none. */
export function PhotoStackImageActions({ isBlocked, onPutOnTop, onTakeOut }: PhotoStackImageActionsProps) {
  return (
    <div className={styles.photoStackImageActions}>
      <Button size="sm" disabled={isBlocked} onClick={onPutOnTop}>
        <Trans comment="Button beside the tiles of a stack of photos: the image shown becomes the one on top, which stands for the stack">
          Nach oben legen
        </Trans>
      </Button>
      <Button size="sm" disabled={isBlocked} onClick={onTakeOut}>
        <Trans comment="Button beside the tiles of a stack of photos: the image shown becomes a photo of its own again">
          Aus dem Stapel lösen
        </Trans>
      </Button>
    </div>
  );
}
