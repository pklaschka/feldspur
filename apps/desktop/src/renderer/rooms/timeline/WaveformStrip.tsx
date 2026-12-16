import { keepPreviousData, useQuery } from "@tanstack/react-query";
import type { WaveformScale } from "@feldspur/core/waveform";
import { useEffect, useRef, type HTMLAttributes, type ReactNode } from "react";
import { getWaveformPeaksQuery, usePlatform } from "../../platform/index.ts";
import { toCSSVars } from "../../ui/index.ts";
import { formatPercent } from "./axis.ts";
import { WAVEFORM_PICTURE_OVERSCAN_FACTOR, getPictureMediaRange, getWaveformShape } from "./anchorRefinement.ts";
import styles from "./WaveformStrip.module.css";

/**
 * A waveform's picture is this many pixels wide, a fifth of it (600) visible; the style sheet stretches it to the
 * strip.
 */
const COLUMN_COUNT = 3000;
/** Height of the picture in pixels; the waveform stands to both sides of its middle. */
const HEIGHT_PX = 120;
/** Matches when the window is dark; the colour of the kind differs between light and dark. */
const DARK_SCHEME_QUERY = "(prefers-color-scheme: dark)";

/** Properties of `WaveformStrip`. */
export interface WaveformStripProps {
  sourceId: string;
  /** Decides the colour of the waveform, as on the time axis. */
  // union: the kinds of sources (`SourceKind` of `@feldspur/core`) that are recordings and so have a waveform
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
 * One of the two waveforms of fine alignment: a strip that shows the sound of a recording around a point, the point in
 * its middle. The waveform is drawn once over five times the visible stretch and shifted by the style sheet as the
 * point moves, so dragging draws nothing anew; only a move by a whole view fetches the next part. The picture is not
 * said to screen readers; the caption and, on a strip that is dragged, the slider's value are.
 */
export function WaveformStrip(props: WaveformStripProps) {
  const { sourceId, pointMediaMs, visibleDurationMs, scale } = props;
  const platform = usePlatform();
  const canvas = useRef<HTMLCanvasElement>(null);
  const { startMediaMs, pictureDurationMs } = getPictureMediaRange(pointMediaMs, visibleDurationMs);
  const peaksQuery = useQuery({
    ...getWaveformPeaksQuery(platform, sourceId, {
      fromMediaMs: Math.max(0, startMediaMs),
      toMediaMs: startMediaMs + pictureDurationMs,
      bucketCount: COLUMN_COUNT,
    }),
    // While the next part loads, the last one stays in place (its peaks say where they lie), so the waveform does not
    // blink away as it is dragged across a step.
    placeholderData: keepPreviousData,
  });
  const peaks = peaksQuery.data ?? null;
  // Built from the two numbers, not handed on from `getPictureMediaRange`, whose result is new with every move: so the
  // React Compiler keeps the shape, and the picture is drawn anew only when its part of the file, the peaks or the
  // scale change.
  const waveformShape = getWaveformShape(peaks, { startMediaMs, pictureDurationMs }, COLUMN_COUNT, scale);
  // Paints the waveform's shape onto the canvas, and paints it again when the window turns dark or light: the colour of
  // the kind differs between the two, and the canvas does not follow the style sheet by itself.
  useEffect(() => {
    const element = canvas.current;
    const context = element?.getContext("2d");
    if (!element || !context) return;
    const paint = () => {
      context.clearRect(0, 0, COLUMN_COUNT, HEIGHT_PX);
      // The colour of the kind, as the strip's text has it: a canvas cannot read a CSS variable by itself.
      context.fillStyle = getComputedStyle(element).color;
      waveformShape.forEach((level, column) => {
        const columnHeightPx = Math.max(1, Math.round(level * HEIGHT_PX));
        context.fillRect(column, (HEIGHT_PX - columnHeightPx) / 2, 1, columnHeightPx);
      });
    };
    paint();
    const listening = new AbortController();
    matchMedia(DARK_SCHEME_QUERY).addEventListener("change", paint, { signal: listening.signal });
    return () => listening.abort();
  }, [waveformShape]);
  // How far the point lies from the middle of the picture, as a fraction of the picture's width.
  const pictureShiftFraction = (pointMediaMs - (startMediaMs + pictureDurationMs / 2)) / pictureDurationMs;
  return (
    <div className={styles.waveformStrip} data-kind={props.kind} {...props.stripProps}>
      <canvas
        ref={canvas}
        className={styles.waveform}
        style={toCSSVars({
          "picture-shift": formatPercent(-pictureShiftFraction),
          "waveform-picture-overscan-factor": String(WAVEFORM_PICTURE_OVERSCAN_FACTOR),
        })}
        width={COLUMN_COUNT}
        height={HEIGHT_PX}
        aria-hidden="true"
      />
      <p className={styles.caption}>{props.caption}</p>
      {props.children}
    </div>
  );
}
