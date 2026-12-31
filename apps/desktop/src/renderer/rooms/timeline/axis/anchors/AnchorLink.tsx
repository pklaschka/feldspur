import { toCSSVars } from "../../../../ui/index.ts";
import { formatPercent } from "../../../../session/index.ts";
import styles from "./AnchorLink.module.css";

/** Properties of `AnchorLink`. */
export interface AnchorLinkProps {
  /** Where on the axis the lower point lies, from which the line starts. */
  axisFraction: number;
  /** Where on the axis the other point lies, where the line ends. */
  otherPointAxisFraction: number;
  /** How many tracks the line crosses on its way up to the other point. */
  trackCount: number;
}

/**
 * The dashed line between the two points of an anchor on the time axis: drawn in the track lane of the lower point, from
 * its middle up to the middle of the other point's track, under the two marks. When the clocks agree with the anchor,
 * both points lie at the same moment and the line is upright; an anchor that disagrees with the others (an
 * overdetermined clock) places its points apart, and the line slants between them. Only a picture; the marks say what
 * it means.
 */
export function AnchorLink({ axisFraction, otherPointAxisFraction, trackCount }: AnchorLinkProps) {
  const isLowerPointLeft = axisFraction <= otherPointAxisFraction;
  return (
    <svg
      className={styles.anchorLink}
      style={toCSSVars({
        "start-axis-fraction": formatPercent(Math.min(axisFraction, otherPointAxisFraction)),
        "length-axis-fraction": formatPercent(Math.abs(otherPointAxisFraction - axisFraction)),
        "track-count": String(trackCount),
      })}
      viewBox="0 0 1 1"
      preserveAspectRatio="none"
      aria-hidden="true"
    >
      <line x1={isLowerPointLeft ? 0 : 1} y1={1} x2={isLowerPointLeft ? 1 : 0} y2={0} />
    </svg>
  );
}
