import { useLingui } from "@lingui/react/macro";
import { Icon, toCSSVars } from "../../ui/index.ts";
import { formatPercent } from "./axis.ts";
import styles from "./PendingAnchorMark.module.css";

/**
 * The first point of the anchor that is being set, on the track of its device: a mark like a set anchor's, in the
 * accent colour with a soft ring. It follows the point as it is moved in the task panel.
 */
export function PendingAnchorMark({ axisFraction }: { axisFraction: number }) {
  const { t } = useLingui();
  const label = t({
    comment: "Name of the mark on the time axis that shows the first point of the anchor that is being set",
    message: "Stelle 1",
  });
  return (
    <span
      role="img"
      aria-label={label}
      className={styles.pendingAnchorMark}
      style={toCSSVars({ at: formatPercent(axisFraction) })}
      title={label}
    >
      <Icon name="anchor" />
    </span>
  );
}
