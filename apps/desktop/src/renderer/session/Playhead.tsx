import { useEffect, useRef } from "react";
import { onPosition, playback, usePlayback } from "../platform/index.ts";
import { type AxisRange, formatPercent, getAxisFraction } from "../model/index.ts";
import styles from "./Playhead.module.css";

/**
 * The playhead: a line at the current moment of the shared playback, over whatever it is placed on (the tracks, the
 * minimap). It moves up to 60 times per second, so it follows the playback store directly and writes its position to
 * its own element; React does not re-render. Hidden while the playback has no position or is outside `axisRange`, and,
 * with `onlyWhilePlaying`, while nothing plays (fine alignment, where the line only shows which point is being heard).
 * With `positionPlainDateTimeMs` it is at that moment instead of the playback's (`null`: hidden), as for a diary entry
 * that is open while nothing plays.
 */
export function Playhead(props: {
  axisRange: AxisRange;
  onlyWhilePlaying?: boolean;
  positionPlainDateTimeMs?: number | null;
}) {
  const { positionPlainDateTimeMs: fixedPlainDateTimeMs } = props;
  const playheadLine = useRef<HTMLDivElement>(null);
  const { startPlainDateTimeMs, endPlainDateTimeMs } = props.axisRange;
  const isPlaying = usePlayback((state) => state.playing);
  const isShown = isPlaying || !props.onlyWhilePlaying;
  // Syncs the line with the position given or, without one, with every change of the shared playback, which lives
  // outside React.
  useEffect(() => {
    const element = playheadLine.current;
    if (!element) return;
    if (!isShown) {
      element.hidden = true;
      return;
    }
    const writePosition = (positionPlainDateTimeMs: number | null) => {
      const axisFraction =
        positionPlainDateTimeMs === null
          ? null
          : getAxisFraction({ startPlainDateTimeMs, endPlainDateTimeMs }, positionPlainDateTimeMs);
      element.hidden = axisFraction === null || axisFraction < 0 || axisFraction > 1;
      if (axisFraction !== null) element.style.setProperty("--axis-fraction", formatPercent(axisFraction));
    };
    if (fixedPlainDateTimeMs !== undefined) return writePosition(fixedPlainDateTimeMs);
    writePosition(playback.get().positionPlainDateTimeMs);
    return onPosition(writePosition);
  }, [startPlainDateTimeMs, endPlainDateTimeMs, isShown, fixedPlainDateTimeMs]);
  return <div ref={playheadLine} className={styles.playhead} data-playhead hidden aria-hidden="true" />;
}
