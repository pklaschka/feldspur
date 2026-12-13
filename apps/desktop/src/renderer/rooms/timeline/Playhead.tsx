import { useEffect, useRef } from "react";
import { onPosition, playback } from "../../platform/index.ts";
import { cx } from "../../ui/index.ts";
import { getShare, toPercent, type AxisRange } from "./axis.ts";
import styles from "./Playhead.module.css";

/**
 * The playhead: a line at the moment the shared playback stands at, over whatever it is laid on (the tracks, the
 * day strip). It moves up to 60 times per second, so it follows the playback store directly and writes its place to
 * its own element; React does not draw anew. Hidden while the playback stands nowhere.
 */
export function Playhead({ range, className }: { range: AxisRange; className?: string }) {
  const line = useRef<HTMLDivElement>(null);
  const { startPlainDateTimeMs, endPlainDateTimeMs } = range;
  useEffect(() => {
    const writePosition = (positionPlainDateTimeMs: number | null) => {
      const element = line.current;
      if (!element) return;
      const share =
        positionPlainDateTimeMs === null
          ? null
          : getShare({ startPlainDateTimeMs, endPlainDateTimeMs }, positionPlainDateTimeMs);
      element.hidden = share === null || share < 0 || share > 1;
      if (share !== null) element.style.setProperty("--at", toPercent(share));
    };
    writePosition(playback.get().positionPlainDateTimeMs);
    return onPosition(writePosition);
  }, [startPlainDateTimeMs, endPlainDateTimeMs]);
  return <div ref={line} className={cx(styles.playhead, className)} data-playhead hidden aria-hidden="true" />;
}
