import { Trans, useLingui } from "@lingui/react/macro";
import type { WaveformScale } from "@feldspur/core/waveform";
import { useState, type KeyboardEvent, type PointerEvent } from "react";
import { OWN_ARROW_KEYS_PROPS } from "../../commands/index.ts";
import { formatSecondsDigits } from "../../i18n/index.ts";
import { Icon, toCSSVars } from "../../ui/index.ts";
import { formatPercent, Playhead, type AxisRange } from "../../session/index.ts";
import {
  getRefinedDeviceClockMediaMs,
  getRefinementOffsetLimits,
  getWaveformPictureSize,
  type AnchorRefinement,
} from "./anchorRefinement.ts";
import type { AnchorPoint } from "./anchorPoints.ts";
import { observeDevicePixelSize, type DevicePixelSize } from "./devicePixelSize.ts";
import { WaveformPicture } from "./WaveformPicture.tsx";
import styles from "./AnchorRefinementWaveforms.module.css";

/** Properties of `AnchorRefinementWaveforms`. */
export interface AnchorRefinementWaveformsProps {
  anchorRefinement: AnchorRefinement;
  refinementOffsetMs: number;
  visibleDurationMs: number;
  scale: WaveformScale;
  /** Moves the lower waveform to a new offset. */
  onMove: (refinementOffsetMs: number) => void;
}

/** An arrow key moves the waveform by this fraction of what is visible; with Shift ten times as far. */
const KEY_STEP_VISIBLE_DURATION_FRACTION = 1 / 500;

/**
 * The two waveforms of fine alignment laid over each other in one area, with the line of the moment through its
 * middle: the recording that stands still is filled above the middle, the device's below it, and each is traced as a
 * line in the other's half (`WaveformPicture`), so their peaks are compared directly. The area is a slider that moves
 * the device's waveform (drag it, or ← and →; Shift goes ten times as far). A caption in each half names its
 * recording; a small mark in the lower half stays where the waveform lay before; while “Anhören” sounds, the
 * playhead runs across both.
 */
export function AnchorRefinementWaveforms(props: AnchorRefinementWaveformsProps) {
  const { anchorRefinement, refinementOffsetMs, visibleDurationMs, scale, onMove } = props;
  const { referencePoint, deviceClockPoint } = anchorRefinement;
  const sliderProps = useSliderProps(anchorRefinement, refinementOffsetMs);
  const waveformDrag = useWaveformDragHandlers(refinementOffsetMs, visibleDurationMs, onMove);
  // The pictures wait for the size of the area: each has a column per device pixel of it.
  const [areaSize, setAreaSize] = useState<DevicePixelSize | null>(null);
  const observeAreaSize = (waveformArea: HTMLDivElement) =>
    observeDevicePixelSize(waveformArea, (size) =>
      setAreaSize((knownSize) =>
        knownSize?.widthPx === size.widthPx && knownSize.heightPx === size.heightPx ? knownSize : size,
      ),
    );
  const pictureSize = getWaveformPictureSize(areaSize);
  return (
    <div className={styles.anchorRefinementWaveforms}>
      {/* An element with the role, not `<input type="range">`: the waveform itself is what is dragged, and the input
          would draw a track and a thumb of its own. */}
      <div {...waveformDrag} {...sliderProps} ref={observeAreaSize} className={styles.waveformArea}>
        {areaSize !== null && (
          <>
            <WaveformPicture
              sourceId={referencePoint.source.id}
              pointMediaMs={referencePoint.atMediaMs}
              visibleDurationMs={visibleDurationMs}
              scale={scale}
              isMoved={false}
              pictureSize={pictureSize}
            />
            <WaveformPicture
              sourceId={deviceClockPoint.source.id}
              pointMediaMs={getRefinedDeviceClockMediaMs(anchorRefinement, refinementOffsetMs)}
              visibleDurationMs={visibleDurationMs}
              scale={scale}
              isMoved
              pictureSize={pictureSize}
            />
          </>
        )}
        <span className={styles.middleLine} />
        <PreviousAlignmentMark refinementOffsetMs={refinementOffsetMs} visibleDurationMs={visibleDurationMs} />
        <span className={styles.momentLine} />
        <ListenPlayhead referencePoint={referencePoint} visibleDurationMs={visibleDurationMs} />
      </div>
      {/* Beside the slider, not in it: what lies inside a slider is not read out. */}
      <WaveformCaption anchorPoint={referencePoint} isMoved={false} />
      <WaveformCaption anchorPoint={deviceClockPoint} isMoved />
    </div>
  );
}

/**
 * What stands in the corner of a waveform's half: a patch in the waveform's colour, its recording (in the colour of
 * its kind, as on the time axis), the device, and whether the waveform stands still or is dragged.
 */
function WaveformCaption({ anchorPoint, isMoved }: { anchorPoint: AnchorPoint; isMoved: boolean }) {
  const deviceLabel = anchorPoint.source.deviceLabel;
  return (
    <p className={styles.caption} data-moved={isMoved || undefined}>
      <span className={styles.captionPatch} aria-hidden="true" />
      <strong className={styles.recordingLabel} data-kind={anchorPoint.source.sourceKind}>
        {anchorPoint.source.label}
      </strong>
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
    </p>
  );
}

/**
 * Where one listens while “Anhören” sounds: the playhead across both waveforms, at the point of the recording that
 * stands still which the shared playback has reached (the dragged recording sounds in step with it). Shows nothing
 * while nothing plays, outside the visible stretch, and for a recording without a place on the time axis.
 */
function ListenPlayhead(props: { referencePoint: AnchorPoint; visibleDurationMs: number }) {
  const { source, atMediaMs } = props.referencePoint;
  if (source.startPlainDateTimeMs === null) return null;
  const momentPlainDateTimeMs = source.startPlainDateTimeMs + atMediaMs;
  const visibleRange: AxisRange = {
    startPlainDateTimeMs: momentPlainDateTimeMs - props.visibleDurationMs / 2,
    endPlainDateTimeMs: momentPlainDateTimeMs + props.visibleDurationMs / 2,
  };
  return <Playhead axisRange={visibleRange} onlyWhilePlaying />;
}

/**
 * Where the lower waveform lay before it was moved: a small mark in its half that moves with the waveform. Gone while
 * nothing moved.
 */
function PreviousAlignmentMark(props: { refinementOffsetMs: number; visibleDurationMs: number }) {
  const { t } = useLingui();
  if (props.refinementOffsetMs === 0) return null;
  const areaFraction = 0.5 - props.refinementOffsetMs / props.visibleDurationMs;
  if (areaFraction < 0 || areaFraction > 1) return null;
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
      style={toCSSVars({ "mark-area-fraction": formatPercent(areaFraction) })}
      title={title}
    />
  );
}

/**
 * What makes the area the slider that moves the lower waveform: its role, its name and what it says of its value. The value is how far the
 * waveform moved to the right, so → raises it, as on any slider; the waveform's move to the right is a move of the
 * point under the line to the left (`refinementOffsetMs` falls).
 *
 * @returns The attributes for the slider's element: role and focus, its name, its value in ms and in words, and how
 *   far it goes.
 */
function useSliderProps(anchorRefinement: AnchorRefinement, refinementOffsetMs: number) {
  const { t, i18n } = useLingui();
  const deviceClockLabel = anchorRefinement.deviceClockPoint.source.label;
  const rightwardMoveDurationMs = -refinementOffsetMs;
  const { minRefinementOffsetMs, maxRefinementOffsetMs } = getRefinementOffsetLimits(anchorRefinement);
  const moveSeconds = formatSecondsDigits(rightwardMoveDurationMs, i18n.locale, {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
    signDisplay: "exceptZero",
  });
  return {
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
  } as const;
}

/**
 * Dragging the lower waveform and moving it with the arrow keys. Dragging to the right brings an earlier point of the
 * recording under the middle line, so the offset falls; the keys move the waveform the way their arrows point.
 *
 * @returns The handlers for the element of the area.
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
      const areaWidthPx = event.currentTarget.getBoundingClientRect().width || 1;
      const movedDurationMs = ((event.clientX - dragStart.clientX) / areaWidthPx) * visibleDurationMs;
      onMove(dragStart.refinementOffsetMs - movedDurationMs);
    },
    onPointerUp: () => setDragStart(null),
    onPointerCancel: () => setDragStart(null),
    onLostPointerCapture: () => setDragStart(null),
    // The arrow keys move the curve; the room's commands on them wait while the focus is here.
    ...OWN_ARROW_KEYS_PROPS,
    onKeyDown: (event: KeyboardEvent<HTMLDivElement>) => {
      if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
      event.preventDefault();
      const stepDurationMs =
        Math.max(1, visibleDurationMs * KEY_STEP_VISIBLE_DURATION_FRACTION) * (event.shiftKey ? 10 : 1);
      onMove(refinementOffsetMs + (event.key === "ArrowLeft" ? stepDurationMs : -stepDurationMs));
    },
  };
}
