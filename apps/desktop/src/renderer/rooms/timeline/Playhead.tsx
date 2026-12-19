import { useEffect, useRef } from "react";
import { onPosition, playback } from "../../platform/index.ts";
import { getAxisFraction, formatPercent, type AxisRange } from "./axis.ts";
import styles from "./Playhead.module.css";

/**
 * The playhead: a line at the moment the shared playback stands at, over whatever it is laid on (the tracks, the
 * minimap). It moves up to 60 times per second, so it follows the playback store directly and writes its place to
 * its own element; React does not draw anew. Hidden while the playback stands nowhere.
 */
export function Playhead({ axisRange }: { axisRange: AxisRange }) {
  const playheadLine = useRef<HTMLDivElement>(null);
  const { startPlainDateTimeMs, endPlainDateTimeMs } = axisRange;
  useEffect(() => {
    const writePosition = (positionPlainDateTimeMs: number | null) => {
      const element = playheadLine.current;
      if (!element) return;
      const axisFraction =
        positionPlainDateTimeMs === null
          ? null
          : getAxisFraction({ startPlainDateTimeMs, endPlainDateTimeMs }, positionPlainDateTimeMs);
      element.hidden = axisFraction === null || axisFraction < 0 || axisFraction > 1;
      if (axisFraction !== null) element.style.setProperty("--axis-fraction", formatPercent(axisFraction));
    };
    writePosition(playback.get().positionPlainDateTimeMs);
    return onPosition(writePosition);
  }, [startPlainDateTimeMs, endPlainDateTimeMs]);
  return <div ref={playheadLine} className={styles.playhead} data-playhead hidden aria-hidden="true" />;
}
