import { Trans, useLingui } from "@lingui/react/macro";
import type { WaveformScale } from "@feldspur/core/waveform";
import { useState, type KeyboardEvent, type PointerEvent } from "react";
import { OWN_ARROW_KEYS_PROPS } from "../../commands/index.ts";
import { formatSecondsDigits } from "../../i18n/index.ts";
import { getSharedTooltipProps, Icon, toCSSVars } from "../../ui/index.ts";
import { formatPercent, Playhead, type AxisRange } from "../../session/index.ts";
import {
  isWaveformMoved,
  getRefinedDeviceClockMediaMs,
  getRefinementOffsetLimits,
  getStretchesOutsideRecording,
  type AnchorRefinement,
} from "./anchorRefinement.ts";
import type { AnchorPoint } from "./anchorPoints.ts";
import { AnchorRefinementTicks } from "./AnchorRefinementTicks.tsx";
import { observeDevicePixelSize, type DevicePixelSize } from "./devicePixelSize.ts";
import { useIsWaveformMissing } from "./useWaveformTiles.ts";
import { WaveformPicture } from "./WaveformPicture.tsx";
import styles from "./AnchorRefinementWaveforms.module.css";

/** Properties of `AnchorRefinementWaveforms`. */
export interface AnchorRefinementWaveformsProps {
  /** The anchor at the chosen place (`getRefinementAtPlace`). */
  anchorRefinement: AnchorRefinement;
  refinementOffsetMs: number;
  visibleDurationMs: number;
  scale: WaveformScale;
  /** While the place still changes, the pictures load nothing new (`WaveformPicture`). */
  isLoadingHeld: boolean;
  /** Moves the outline to a new offset. */
  onMove: (refinementOffsetMs: number) => void;
}

/** What the hatches and the caption of a waveform need: its point under the line, and how much time is visible. */
interface WaveformPlaceProps {
  anchorPoint: AnchorPoint;
  visibleDurationMs: number;
  isMoved: boolean;
}

/**
 * The size of the area while it is not laid out (in tests without layout): the pictures are drawn all the same, on as
 * many pixels as a small task panel has.
 */
const UNMEASURED_AREA_SIZE: DevicePixelSize = { widthPx: 600, heightPx: 160, pixelRatio: 1 };

/** An arrow key moves the waveform by this fraction of what is visible: about two pixels. */
const KEY_STEP_VISIBLE_DURATION_FRACTION = 1 / 500;

/** With Shift an arrow key goes this many times as far. */
const FAR_KEY_STEP_FACTOR = 10;

/**
 * The two waveforms of fine alignment laid over each other in one area, with the line of the moment through its
 * middle: the recording that stands still is a filled surface, the device's an outline over it (`WaveformPicture`), so
 * the outline runs along the edge of the surface once both lie right. The area is a slider that moves the outline
 * (drag it, or ← and →; Shift goes ten times as far). A caption in the upper corner names the recording that stands
 * still, one in the lower corner the dragged one; where a recording has not begun yet or is over, its half is hatched
 * and its caption says so, as it does when the waveform cannot be computed. A small mark in the lower half stays where
 * the outline lay before; while “Anhören” sounds, the playhead runs across both. Time marks below the area say how much
 * time it shows (`AnchorRefinementTicks`).
 */
export function AnchorRefinementWaveforms(props: AnchorRefinementWaveformsProps) {
  const { anchorRefinement, refinementOffsetMs, visibleDurationMs, scale, isLoadingHeld, onMove } = props;
  const { referencePoint, deviceClockPoint } = anchorRefinement;
  const sliderProps = useSliderProps(anchorRefinement, refinementOffsetMs);
  const waveformDrag = useWaveformDragHandlers(refinementOffsetMs, visibleDurationMs, onMove);
  const refinedDeviceClockPoint: AnchorPoint = {
    source: deviceClockPoint.source,
    atMediaMs: getRefinedDeviceClockMediaMs(anchorRefinement, refinementOffsetMs),
  };
  const [areaSize, observeAreaSize] = useAreaSize();
  const pictureSize = areaSize !== null && areaSize.widthPx > 0 ? areaSize : UNMEASURED_AREA_SIZE;
  const captionView = { visibleDurationMs, visibleColumnCount: pictureSize.widthPx };
  return (
    <>
      <div className={styles.anchorRefinementWaveforms}>
        {/* An element with the role, not `<input type="range">`: the waveform itself is what is dragged, and the input
            would draw a track and a thumb of its own. */}
        <div {...waveformDrag} {...sliderProps} ref={observeAreaSize} className={styles.waveformArea}>
          <OutsideRecordingHatches anchorPoint={referencePoint} visibleDurationMs={visibleDurationMs} isMoved={false} />
          <OutsideRecordingHatches
            anchorPoint={refinedDeviceClockPoint}
            visibleDurationMs={visibleDurationMs}
            isMoved
          />
          {areaSize !== null && (
            <>
              <WaveformPicture
                anchorPoint={referencePoint}
                pointOffsetMs={0}
                visibleDurationMs={visibleDurationMs}
                scale={scale}
                isMoved={false}
                areaSize={pictureSize}
                isLoadingHeld={isLoadingHeld}
              />
              <WaveformPicture
                anchorPoint={deviceClockPoint}
                pointOffsetMs={refinementOffsetMs}
                visibleDurationMs={visibleDurationMs}
                scale={scale}
                isMoved
                areaSize={pictureSize}
                isLoadingHeld={isLoadingHeld}
              />
            </>
          )}
          <span className={styles.middleLine} />
          <PreviousAlignmentMark refinementOffsetMs={refinementOffsetMs} visibleDurationMs={visibleDurationMs} />
          <span className={styles.momentLine} />
          <ListenPlayhead referencePoint={referencePoint} visibleDurationMs={visibleDurationMs} />
        </div>
        {/* Beside the slider, not in it: what lies inside a slider is not read out. */}
        <WaveformCaption anchorPoint={referencePoint} {...captionView} isMoved={false} />
        <WaveformCaption anchorPoint={refinedDeviceClockPoint} {...captionView} isMoved />
      </div>
      <AnchorRefinementTicks
        referencePoint={referencePoint}
        visibleDurationMs={visibleDurationMs}
        areaWidthPx={pictureSize.widthPx / pictureSize.pixelRatio}
      />
    </>
  );
}

/** Hatches a waveform's half of the area where the view reaches beyond its recording. The caption says it in words. */
function OutsideRecordingHatches({ anchorPoint, visibleDurationMs, isMoved }: WaveformPlaceProps) {
  const { beforeStartAreaFraction, afterEndAreaFraction } = getStretchesOutsideRecording(
    anchorPoint.atMediaMs,
    visibleDurationMs,
    anchorPoint.source.durationMs,
  );
  return (
    <>
      <span
        className={styles.outsideRecording}
        data-moved={isMoved || undefined}
        style={toCSSVars({ "outside-area-fraction": formatPercent(beforeStartAreaFraction) })}
        hidden={beforeStartAreaFraction === 0}
      />
      <span
        className={styles.outsideRecording}
        data-moved={isMoved || undefined}
        data-after-end
        style={toCSSVars({ "outside-area-fraction": formatPercent(afterEndAreaFraction) })}
        hidden={afterEndAreaFraction === 0}
      />
    </>
  );
}

/**
 * What stands in the corner of a waveform's half: a patch drawn like the waveform (filled or an outline), its recording
 * (in the colour of its kind, as on the time axis), the device, whether the waveform stands still or is dragged, and
 * where the view reaches beyond the recording or, instead, that the waveform cannot be computed.
 *
 * @param props.visibleColumnCount How many device pixels wide the picture is, as `WaveformPicture` loads it.
 */
function WaveformCaption(props: WaveformPlaceProps & { visibleColumnCount: number }) {
  const { anchorPoint, visibleDurationMs, visibleColumnCount, isMoved } = props;
  const deviceLabel = anchorPoint.source.deviceLabel;
  const isWaveformMissing = useIsWaveformMissing(anchorPoint.source, {
    pointMediaMs: anchorPoint.atMediaMs,
    visibleDurationMs,
    visibleColumnCount,
  });
  return (
    <p className={styles.caption} data-moved={isMoved || undefined}>
      <span className={styles.captionPatch} aria-hidden="true" />
      <strong className={styles.recordingLabel} data-kind={anchorPoint.source.sourceKind}>
        {anchorPoint.source.label}
      </strong>
      {isMoved ? (
        <Trans comment="On the dragged waveform of fine alignment, after the short label of the recording; {deviceLabel}: name of its device">
          {deviceLabel} · ziehen
        </Trans>
      ) : (
        <Trans comment="On the waveform of fine alignment that stands still, after the short label of the recording; {deviceLabel}: name of its device">
          {deviceLabel} · bleibt stehen
        </Trans>
      )}{" "}
      {isWaveformMissing ? (
        <strong className={styles.missingWaveform}>
          <Trans comment="On a waveform of fine alignment, after “A-01 Recorder · stays put”: the waveform is not there, for example because the file was moved">
            Die Wellenform lässt sich nicht berechnen.
          </Trans>
        </strong>
      ) : (
        <OutsideRecordingNote anchorPoint={anchorPoint} visibleDurationMs={visibleDurationMs} />
      )}
      {isMoved && <Icon name="grip" />}
    </p>
  );
}

/** Says in the caption that nothing was recorded where the half of the waveform is hatched; nothing while it is not. */
function OutsideRecordingNote({ anchorPoint, visibleDurationMs }: Omit<WaveformPlaceProps, "isMoved">) {
  const { beforeStartAreaFraction, afterEndAreaFraction } = getStretchesOutsideRecording(
    anchorPoint.atMediaMs,
    visibleDurationMs,
    anchorPoint.source.durationMs,
  );
  if (beforeStartAreaFraction > 0 && afterEndAreaFraction > 0) {
    return (
      <Trans comment="On a waveform of fine alignment, after “A-01 Recorder · stays put”: the view shows time before the recording starts and after it ends">
        · davor und danach keine Aufnahme
      </Trans>
    );
  }
  if (beforeStartAreaFraction > 0) {
    return (
      <Trans comment="On a waveform of fine alignment, after “A-01 Recorder · stays put”: the hatched part of the view lies before the recording starts">
        · Aufnahme beginnt erst hier
      </Trans>
    );
  }
  if (afterEndAreaFraction > 0) {
    return (
      <Trans comment="On a waveform of fine alignment, after “A-01 Recorder · stays put”: the hatched part of the view lies after the recording ends">
        · Aufnahme endet hier
      </Trans>
    );
  }
  return null;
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
 * Where the outline lay before it was moved: a small mark in the lower half that moves with the waveform. Gone while
 * nothing moved.
 */
function PreviousAlignmentMark(props: { refinementOffsetMs: number; visibleDurationMs: number }) {
  const { t } = useLingui();
  if (!isWaveformMoved(props.refinementOffsetMs)) return null;
  const areaFraction = 0.5 - props.refinementOffsetMs / props.visibleDurationMs;
  if (areaFraction < 0 || areaFraction > 1) return null;
  const markName = t({
    comment:
      "Tooltip and name of the small mark on the dragged waveform of fine alignment that shows where the waveform lay before",
    message: "Lage vor dem Feinabgleich",
  });
  return (
    <span
      className={styles.previousAlignmentMark}
      role="img"
      aria-label={markName}
      style={toCSSVars({ "mark-area-fraction": formatPercent(areaFraction) })}
      {...getSharedTooltipProps(markName)}
    />
  );
}

/**
 * The size of the area, which the pictures wait for: each has exactly its device pixels.
 *
 * @returns The size, `null` until it is known, and the ref callback for the area's element.
 */
function useAreaSize() {
  const [areaSize, setAreaSize] = useState<DevicePixelSize | null>(null);
  const observeAreaSize = (waveformArea: HTMLDivElement) =>
    observeDevicePixelSize(waveformArea, (size) =>
      setAreaSize((knownSize) =>
        knownSize?.widthPx === size.widthPx &&
        knownSize.heightPx === size.heightPx &&
        knownSize.pixelRatio === size.pixelRatio
          ? knownSize
          : size,
      ),
    );
  return [areaSize, observeAreaSize] as const;
}

/**
 * What makes the area the slider that moves the dragged waveform: its role, its name and what it says of its value. The value is how far the
 * waveform moved to the right, so → raises it, as on any slider; the waveform's move to the right is a move of the
 * point under the line to the left (`refinementOffsetMs` falls).
 *
 * @returns The attributes for the slider's element: role and focus, its name, its value in ms and in words, and how
 *   far it goes.
 */
function useSliderProps(anchorRefinement: AnchorRefinement, refinementOffsetMs: number) {
  const { t, i18n } = useLingui();
  const deviceClockLabel = anchorRefinement.deviceClockPoint.source.label;
  // Whole ms: what a screen reader could be told of the fractions helps nobody.
  const rightwardMoveDurationMs = Math.round(-refinementOffsetMs);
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
        "Name of the dragged waveform of fine alignment, a slider; {deviceClockLabel}: short label of the recording",
      message: `Welle von ${deviceClockLabel} verschieben`,
    }),
    "aria-valuenow": rightwardMoveDurationMs,
    // A file of unknown length lets the waveform go on to the left without end.
    "aria-valuemin": maxRefinementOffsetMs === null ? undefined : -maxRefinementOffsetMs,
    "aria-valuemax": -minRefinementOffsetMs,
    "aria-valuetext": t({
      comment:
        "Value of the slider that moves the dragged waveform of fine alignment; {moveSeconds}: seconds the waveform is moved, with two decimals, + to the right, − to the left",
      message: `${moveSeconds} s`,
    }),
  } as const;
}

/**
 * Dragging the outline and moving it with the arrow keys. Dragging to the right brings an earlier point of the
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
        visibleDurationMs * KEY_STEP_VISIBLE_DURATION_FRACTION * (event.shiftKey ? FAR_KEY_STEP_FACTOR : 1);
      onMove(refinementOffsetMs + (event.key === "ArrowLeft" ? stepDurationMs : -stepDurationMs));
    },
  };
}
