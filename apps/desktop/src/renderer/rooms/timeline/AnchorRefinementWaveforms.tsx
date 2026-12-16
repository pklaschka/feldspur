import { Trans, useLingui } from "@lingui/react/macro";
import type { WaveformScale } from "@feldspur/core/waveform";
import { useState, type KeyboardEvent, type PointerEvent } from "react";
import { formatSecondsDigits } from "../../i18n/index.ts";
import { Icon, toCSSVars } from "../../ui/index.ts";
import { getRefinedDeviceClockMediaMs, getRefinementOffsetLimits, type AnchorRefinement } from "./anchorRefinement.ts";
import type { AnchorPoint } from "./anchorPoints.ts";
import { formatPercent } from "./axis.ts";
import { WaveformStrip } from "./WaveformStrip.tsx";
import styles from "./AnchorRefinementWaveforms.module.css";

/** An arrow key moves the waveform by this fraction of what is visible; with Shift ten times as far. */
const KEY_STEP_VISIBLE_DURATION_FRACTION = 1 / 500;

/** Properties of `AnchorRefinementWaveforms`. */
export interface AnchorRefinementWaveformsProps {
  anchorRefinement: AnchorRefinement;
  refinementOffsetMs: number;
  visibleDurationMs: number;
  scale: WaveformScale;
  /** Moves the lower waveform to a new offset. */
  onMove: (refinementOffsetMs: number) => void;
}

/**
 * The two waveforms over each other with the line of the moment through their middle: above the recording that stands
 * still, below the device's, which is a slider (drag it, or ← and →; Shift goes ten times as far). A small mark on
 * the lower strip stays where the waveform lay before.
 */
export function AnchorRefinementWaveforms(props: AnchorRefinementWaveformsProps) {
  const { t, i18n } = useLingui();
  const { anchorRefinement, refinementOffsetMs, visibleDurationMs, scale, onMove } = props;
  const { referencePoint, deviceClockPoint } = anchorRefinement;
  const deviceClockLabel = deviceClockPoint.source.label;
  // The slider's value is how far the waveform moved to the right, so → raises it, as on any slider; the waveform's move to
  // the right is a move of the point under the line to the left (`refinementOffsetMs` falls).
  const rightwardMoveDurationMs = -refinementOffsetMs;
  const { minRefinementOffsetMs, maxRefinementOffsetMs } = getRefinementOffsetLimits(anchorRefinement);
  const moveSeconds = formatSecondsDigits(rightwardMoveDurationMs, i18n.locale, {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
    signDisplay: "exceptZero",
  });
  const waveformDrag = useWaveformDragHandlers(refinementOffsetMs, visibleDurationMs, onMove);
  return (
    <div className={styles.anchorRefinementWaveforms}>
      <WaveformStrip
        sourceId={referencePoint.source.id}
        kind={referencePoint.source.kind === "video" ? "video" : "audio"}
        pointMediaMs={referencePoint.atMediaMs}
        visibleDurationMs={visibleDurationMs}
        scale={scale}
        caption={<WaveformCaption point={referencePoint} isMoved={false} />}
      />
      <WaveformStrip
        sourceId={deviceClockPoint.source.id}
        kind={deviceClockPoint.source.kind === "video" ? "video" : "audio"}
        pointMediaMs={getRefinedDeviceClockMediaMs(anchorRefinement, refinementOffsetMs)}
        visibleDurationMs={visibleDurationMs}
        scale={scale}
        caption={<WaveformCaption point={deviceClockPoint} isMoved />}
        // A strip with the role, not `<input type="axisRange">`: the waveform itself is what is dragged, and the input would draw
        // a track and a thumb of its own.
        stripProps={{
          ...waveformDrag,
          role: "slider",
          tabIndex: 0,
          "aria-orientation": "horizontal",
          "aria-label": t({
            comment:
              "Name of the lower waveform of fine alignment, a slider; {deviceClockLabel}: short label of the recording",
            message: `Welle von ${deviceClockLabel} verschieben`,
          }),
          "aria-valuenow": rightwardMoveDurationMs,
          // A file of unknown length lets the waveform go on to the left without end.
          "aria-valuemin": maxRefinementOffsetMs === null ? undefined : -maxRefinementOffsetMs,
          "aria-valuemax": -minRefinementOffsetMs,
          "aria-valuetext": t({
            comment:
              "Value of the slider that moves the lower waveform of fine alignment; {moveSeconds}: seconds the waveform is moved, with two decimals, + to the right, − to the left",
            message: `${moveSeconds} s`,
          }),
        }}
      >
        <PreviousAlignmentMark refinementOffsetMs={refinementOffsetMs} visibleDurationMs={visibleDurationMs} />
      </WaveformStrip>
      <span className={styles.momentLine} aria-hidden="true" />
    </div>
  );
}

/** What stands in the corner of a waveform: its recording, the device, and whether the waveform stands still or is dragged. */
function WaveformCaption({ point, isMoved }: { point: AnchorPoint; isMoved: boolean }) {
  const deviceLabel = point.source.deviceLabel;
  return (
    <>
      <strong>{point.source.label}</strong>
      {isMoved ? (
        <Trans comment="On the lower waveform of fine alignment, after the short label of the recording; {deviceLabel}: name of its device">
          {deviceLabel} · ziehen
        </Trans>
      ) : (
        <Trans comment="On the upper waveform of fine alignment, after the short label of the recording; {deviceLabel}: name of its device">
          {deviceLabel} · bleibt stehen
        </Trans>
      )}
      {isMoved && <Icon name="grip" />}
    </>
  );
}

/** Where the lower waveform lay before it was moved: a small mark that moves with the waveform. Gone while nothing moved. */
function PreviousAlignmentMark(props: { refinementOffsetMs: number; visibleDurationMs: number }) {
  const { t } = useLingui();
  if (props.refinementOffsetMs === 0) return null;
  const stripFraction = 0.5 - props.refinementOffsetMs / props.visibleDurationMs;
  if (stripFraction < 0 || stripFraction > 1) return null;
  const title = t({
    comment:
      "Tooltip and name of the small mark on the lower waveform of fine alignment that shows where the waveform lay before",
    message: "Lage vor dem Feinabgleich",
  });
  return (
    <span
      className={styles.previousAlignmentMark}
      role="img"
      aria-label={title}
      style={toCSSVars({ "mark-strip-fraction": formatPercent(stripFraction) })}
      title={title}
    />
  );
}

/**
 * Dragging the lower waveform and moving it with the arrow keys. Dragging to the right brings an earlier point of the
 * recording under the middle line, so the offset falls; the keys move the waveform the way their arrows point.
 *
 * @returns The handlers for the strip's element.
 */
function useWaveformDragHandlers(
  refinementOffsetMs: number,
  visibleDurationMs: number,
  onMove: (refinementOffsetMs: number) => void,
) {
  const [dragStart, setDragStart] = useState<{ clientX: number; refinementOffsetMs: number } | null>(null);
  return {
    onPointerDown: (event: PointerEvent<HTMLDivElement>) => {
      // Only the main button drags: after a right click the context menu may swallow the release, and the drag would hang.
      if (event.button !== 0) return;
      event.currentTarget.setPointerCapture?.(event.pointerId);
      setDragStart({ clientX: event.clientX, refinementOffsetMs });
    },
    onPointerMove: (event: PointerEvent<HTMLDivElement>) => {
      if (!dragStart) return;
      const stripWidthPx = event.currentTarget.getBoundingClientRect().width || 1;
      const movedDurationMs = ((event.clientX - dragStart.clientX) / stripWidthPx) * visibleDurationMs;
      onMove(dragStart.refinementOffsetMs - movedDurationMs);
    },
    onPointerUp: () => setDragStart(null),
    onPointerCancel: () => setDragStart(null),
    onLostPointerCapture: () => setDragStart(null),
    onKeyDown: (event: KeyboardEvent<HTMLDivElement>) => {
      if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
      event.preventDefault();
      const stepDurationMs =
        Math.max(1, visibleDurationMs * KEY_STEP_VISIBLE_DURATION_FRACTION) * (event.shiftKey ? 10 : 1);
      onMove(refinementOffsetMs + (event.key === "ArrowLeft" ? stepDurationMs : -stepDurationMs));
    },
  };
}
