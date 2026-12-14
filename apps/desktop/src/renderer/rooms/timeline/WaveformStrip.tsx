import { keepPreviousData, useQuery } from "@tanstack/react-query";
import type { WaveformScale } from "@feldspur/core/waveform";
import { useEffect, useRef, type HTMLAttributes, type ReactNode } from "react";
import { getWaveformPeaksQuery, usePlatform } from "../../platform/index.ts";
import { toCSSVars } from "../../ui/index.ts";
import { formatPercent } from "./axis.ts";
import {
  DRAWN_DURATION_PER_VISIBLE_DURATION,
  getDrawnMediaRange,
  getColumnLoudnessFractions,
} from "./anchorRefinement.ts";
import styles from "./WaveformStrip.module.css";

/** A wave's picture is this many pixels wide, a third of it visible; the style sheet stretches it to the strip. */
const COLUMN_COUNT = 1800;
/** Height of the picture in pixels; the wave stands to both sides of its middle. */
const HEIGHT_PX = 120;
/** Matches when the window is dark; the colour of the kind differs between light and dark. */
const DARK_SCHEME_QUERY = "(prefers-color-scheme: dark)";

/** Properties of `WaveformStrip`. */
export interface WaveformStripProps {
  sourceId: string;
  /** Decides the colour of the wave, as on the time axis. */
  kind: "audio" | "video";
  /** The point of the recording under the middle of the strip, in ms from the start of the file. */
  pointMediaMs: number;
  /** How much time the strip shows from edge to edge. */
  visibleDurationMs: number;
  scale: WaveformScale;
  /** What stands in the strip's corner: which recording this is and what one does with it. */
  caption: ReactNode;
  /** Marks on the strip, placed by the caller. */
  children?: ReactNode;
  /** For the strip's element, where it is more than a picture: a strip that is dragged is a slider. */
  stripProps?: HTMLAttributes<HTMLDivElement>;
}

/**
 * One of the two waves of fine alignment: a strip that shows the sound of a recording around a point, the point in
 * its middle. The wave is drawn once over three times the visible stretch and shifted by the style sheet as the point
 * moves, so dragging draws nothing anew; only a move by a whole view fetches the next part. The picture is not said to
 * screen readers; the caption and, on a strip that is dragged, the slider's value are.
 */
export function WaveformStrip(props: WaveformStripProps) {
  const { sourceId, pointMediaMs, visibleDurationMs, scale } = props;
  const platform = usePlatform();
  const canvas = useRef<HTMLCanvasElement>(null);
  const { startMediaMs, drawnDurationMs } = getDrawnMediaRange(pointMediaMs, visibleDurationMs);
  const peaksQuery = useQuery({
    ...getWaveformPeaksQuery(platform, sourceId, {
      fromMediaMs: Math.max(0, startMediaMs),
      toMediaMs: startMediaMs + drawnDurationMs,
      bucketCount: COLUMN_COUNT,
    }),
    // While the next part loads, the last one stays in place (its peaks say where they lie), so the wave does not
    // blink away as it is dragged across a step.
    placeholderData: keepPreviousData,
  });
  const peaks = peaksQuery.data ?? null;
  // Built from the two numbers, not handed on from `getDrawnMediaRange`, whose result is new with every move: so the React
  // Compiler keeps the columns, and the picture is drawn anew only when the drawn part, the peaks or the scale change.
  const columns = getColumnLoudnessFractions(peaks, { startMediaMs, drawnDurationMs }, COLUMN_COUNT, scale);
  useEffect(() => {
    const element = canvas.current;
    const context = element?.getContext("2d");
    if (!element || !context) return;
    const paint = () => {
      context.clearRect(0, 0, COLUMN_COUNT, HEIGHT_PX);
      // The colour of the kind, as the strip's text has it: a canvas cannot read a CSS variable by itself.
      context.fillStyle = getComputedStyle(element).color;
      columns.forEach((level, column) => {
        const columnHeightPx = Math.max(1, Math.round(level * HEIGHT_PX));
        context.fillRect(column, (HEIGHT_PX - columnHeightPx) / 2, 1, columnHeightPx);
      });
    };
    paint();
    const listening = new AbortController();
    matchMedia(DARK_SCHEME_QUERY).addEventListener("change", paint, { signal: listening.signal });
    return () => listening.abort();
  }, [columns]);
  // How far the point lies from the middle of the picture, as a fraction of the picture's width.
  const pictureShiftFraction = (pointMediaMs - (startMediaMs + drawnDurationMs / 2)) / drawnDurationMs;
  return (
    <div className={styles.waveformStrip} data-kind={props.kind} {...props.stripProps}>
      <canvas
        ref={canvas}
        className={styles.wave}
        style={toCSSVars({
          pictureShift: formatPercent(-pictureShiftFraction),
          drawnDurationPerVisibleDuration: DRAWN_DURATION_PER_VISIBLE_DURATION,
        })}
        width={COLUMN_COUNT}
        height={HEIGHT_PX}
        aria-hidden="true"
      />
      <span className={styles.caption}>{props.caption}</span>
      {props.children}
    </div>
  );
}
