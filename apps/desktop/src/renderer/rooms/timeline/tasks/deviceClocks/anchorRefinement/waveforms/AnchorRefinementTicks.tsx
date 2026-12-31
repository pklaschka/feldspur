import { useLingui } from "@lingui/react/macro";
import { formatDurationDigits } from "../../../../../../i18n/index.ts";
import { formatPercent } from "../../../../../../session/index.ts";
import { toCSSVars } from "../../../../../../ui/index.ts";
import type { AnchorPoint } from "../../../../anchorPoints.ts";
import { getRefinementTicks } from "./anchorRefinementTicks.ts";
import styles from "./AnchorRefinementTicks.module.css";

/** Properties of `AnchorRefinementTicks`. */
export interface AnchorRefinementTicksProps {
  /** The recording that stands still, and its point under the middle line. */
  referencePoint: AnchorPoint;
  visibleDurationMs: number;
  /** How wide the area of the waveforms is, in CSS pixels. */
  areaWidthPx: number;
}

/**
 * The time marks under the waveforms of fine alignment: small strokes with the point of the recording that stands
 * still, counted from the start of its file. They say how much time one is looking at. Not said to screen readers: the
 * choice “Ausschnitt” says the same, and the move is the slider's value.
 */
export function AnchorRefinementTicks({ referencePoint, visibleDurationMs, areaWidthPx }: AnchorRefinementTicksProps) {
  const { i18n } = useLingui();
  const { source, atMediaMs: middleLineMediaMs } = referencePoint;
  const { ticks, fractionDigits } = getRefinementTicks(
    { middleLineMediaMs, visibleDurationMs, durationMs: source.durationMs },
    areaWidthPx,
  );
  return (
    <ol className={styles.anchorRefinementTicks} aria-hidden="true">
      {ticks.map(({ atMediaMs, areaFraction, hasLabel }) => (
        <li
          key={atMediaMs}
          className={styles.tick}
          style={toCSSVars({ "tick-area-fraction": formatPercent(areaFraction) })}
        >
          {hasLabel && formatDurationDigits(atMediaMs, { fractionDigits, locale: i18n.locale })}
        </li>
      ))}
    </ol>
  );
}
