import { toCSSVars } from "../../ui/index.ts";
import { formatPercent } from "./axis.ts";
import styles from "./AnchorLink.module.css";

/** Properties of `AnchorLink`. */
export interface AnchorLinkProps {
  /** Where on the axis the anchor's moment lies. */
  axisFraction: number;
  /** How many tracks the line crosses on its way up to the other end. */
  trackCount: number;
}

/**
 * The dashed line between the two ends of an anchor on the time axis: drawn in the track lane of the lower end, from
 * its middle up to the middle of the other end's track, under the two marks. Only a picture; the marks say what it means.
 */
export function AnchorLink({ axisFraction, trackCount }: AnchorLinkProps) {
  return (
    <i
      className={styles.anchorLink}
      style={toCSSVars({ at: formatPercent(axisFraction), trackCount })}
      aria-hidden="true"
    />
  );
}
