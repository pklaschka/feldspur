import { useLingui } from "@lingui/react/macro";
import { Icon, toCSSVars } from "../../ui/index.ts";
import { formatPercent } from "../../session/index.ts";
import type { AnchorPointKind } from "./anchorPoints.ts";
import styles from "./PendingAnchorMark.module.css";

/** Properties of `PendingAnchorMark`. */
export interface PendingAnchorMarkProps {
  axisFraction: number;
  /** The first point, in a file of the device whose clock is set, or the second, in the recording with the known time. */
  anchorPointKind: AnchorPointKind;
}

/**
 * A point of the anchor that is being set, on the track of its file: a mark like a set anchor's, in the accent
 * colour with a soft ring. It follows the point as it is moved in the task panel.
 */
export function PendingAnchorMark({ axisFraction, anchorPointKind }: PendingAnchorMarkProps) {
  const { t } = useLingui();
  const label =
    anchorPointKind === "deviceClock"
      ? t({
          comment: "Name of the mark on the time axis that shows the first point of the anchor that is being set",
          message: "Stelle 1",
        })
      : t({
          comment: "Name of the mark on the time axis that shows the second point of the anchor that is being set",
          message: "Stelle 2",
        });
  return (
    // An image with a name, not a control: the point is moved in the task panel. `title` shows the name on hover;
    // the ui tooltip needs a control to hang on.
    <span
      role="img"
      aria-label={label}
      className={styles.pendingAnchorMark}
      style={toCSSVars({ "axis-fraction": formatPercent(axisFraction) })}
      title={label}
    >
      <Icon iconName="anchor" />
    </span>
  );
}
