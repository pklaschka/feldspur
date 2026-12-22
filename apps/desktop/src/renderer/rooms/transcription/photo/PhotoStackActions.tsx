/** What the photo subject sheet can do with a photo below the top one of a stack: put it on top, or take it out. */
import { Trans } from "@lingui/react/macro";
import { Button } from "../../../ui/index.ts";
import styles from "./PhotoStackActions.module.css";

/** Properties of `PhotoStackActions`. */
export interface PhotoStackActionsProps {
  /** Saving failed or a change is under way: the buttons wait. */
  isBlocked: boolean;
  onPutOnTop: () => void;
  onTakeOut: () => void;
}

/** The two buttons beside the tiles, for the photo shown; the one on top already has none. */
export function PhotoStackActions({ isBlocked, onPutOnTop, onTakeOut }: PhotoStackActionsProps) {
  return (
    <div className={styles.photoStackActions}>
      <Button size="sm" disabled={isBlocked} onClick={onPutOnTop}>
        <Trans comment="Button beside the tiles of a stack of photos: the photo shown becomes the one on top, which stands for the stack">
          Nach oben legen
        </Trans>
      </Button>
      <Button size="sm" disabled={isBlocked} onClick={onTakeOut}>
        <Trans comment="Button beside the tiles of a stack of photos: the photo shown becomes a subject of its own again">
          Aus dem Stapel lösen
        </Trans>
      </Button>
    </div>
  );
}
