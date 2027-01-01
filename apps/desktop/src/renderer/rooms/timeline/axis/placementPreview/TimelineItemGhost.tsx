import { toCSSVars } from "../../../../ui/index.ts";
import type { GhostPlacement, TrackItemGhost } from "../../model/index.ts";
import { formatPercent } from "../../../../model/index.ts";
import styles from "./TimelineItemGhost.module.css";

/** Properties of `TimelineItemGhost`. */
export interface TimelineItemGhostProps {
  ghost: TrackItemGhost;
  /** Where the item was before (muted), or where it would move (in the accent color). */
  ghostPlacement: GhostPlacement;
}

/**
 * The outline of an item of the time axis at a place where it currently is not: where it was before its device's clock
 * was synced, or where it would move with the anchor that is being set. A bar for a recording, a diamond for a photo.
 * Only a picture: the item itself says where it is, and the row of the device says what changed.
 */
export function TimelineItemGhost({ ghost, ghostPlacement }: TimelineItemGhostProps) {
  return (
    <i
      className={styles.timelineItemGhost}
      data-shape={ghost.lengthAxisFraction === null ? "moment" : "recording"}
      data-ghost-placement={ghostPlacement}
      aria-hidden="true"
      style={toCSSVars({
        "start-axis-fraction": formatPercent(ghost.startAxisFraction),
        "length-axis-fraction": ghost.lengthAxisFraction === null ? undefined : formatPercent(ghost.lengthAxisFraction),
      })}
    />
  );
}
