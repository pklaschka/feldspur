import { useLingui } from "@lingui/react/macro";
import { formatDurationDigits } from "../../i18n/index.ts";
import { toCSSVars } from "../../ui/index.ts";
import { formatPercent } from "./axis.ts";
import styles from "./PlacementChangeLabel.module.css";

/** Properties of `PlacementChangeLabel`. */
export interface PlacementChangeLabelProps {
  /** Where the first moved file would lie: the label stands just after it. */
  axisFraction: number;
  /** How far the device's files would move; positive is later. Not 0. */
  placementChangeDurationMs: number;
}

/**
 * Says on the track how far the files of a device would move with the anchor that is being set: “rückt 1:03
 * später”, next to the outline of the first file at its new place.
 */
export function PlacementChangeLabel({ axisFraction, placementChangeDurationMs }: PlacementChangeLabelProps) {
  const { t } = useLingui();
  const duration = formatDurationDigits(Math.abs(placementChangeDurationMs));
  return (
    <span className={styles.placementChangeLabel} style={toCSSVars({ at: formatPercent(axisFraction) })}>
      {placementChangeDurationMs > 0
        ? t({
            comment:
              "On a track of the time axis while an anchor is set: the device's files would move later by {duration}, minutes and seconds like “1:03”",
            message: `rückt ${duration} Min. später`,
          })
        : t({
            comment:
              "On a track of the time axis while an anchor is set: the device's files would move earlier by {duration}, minutes and seconds like “1:03”",
            message: `rückt ${duration} Min. früher`,
          })}
    </span>
  );
}
