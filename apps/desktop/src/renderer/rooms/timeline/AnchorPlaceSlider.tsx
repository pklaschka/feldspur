import { Trans, useLingui } from "@lingui/react/macro";
import { SECOND_DURATION_MS, toPlainTimeString } from "@feldspur/core/time";
import type { KeyboardEvent } from "react";
import { OWN_ARROW_KEYS_PROPS } from "../../commands/index.ts";
import { formatDurationDigits } from "../../i18n/index.ts";
import { formatPercent } from "../../session/index.ts";
import { getSharedTooltipProps, Icon, toCSSVars } from "../../ui/index.ts";
import { AnchorPlaceLane } from "./AnchorPlaceLane.tsx";
import { getMediaRangeOfPlaces, getStripFraction, type AnchorPlaceRange } from "./anchorPlace.ts";
import type { AnchorPoint } from "./anchorPoints.ts";
import type { AnchorPlaceStripProps } from "./AnchorPlaceStrip.tsx";
import type { DevicePixelSize } from "./devicePixelSize.ts";
import { PLACE_MARK_PROPS, useStripPointerHandlers, type StripView } from "./useStripPointerHandlers.ts";
import styles from "./AnchorPlaceSlider.module.css";

/** Properties of `AnchorPlaceSlider`. */
export interface AnchorPlaceSliderProps extends AnchorPlaceStripProps {
  anchorPlaceLimits: AnchorPlaceRange;
  stripView: StripView;
  stripSize: DevicePixelSize;
  /** Ref callback for the strip's element, which reports its size. */
  observeStrip: (stripElement: HTMLDivElement) => () => void;
}

/** This close to the mark, the word “bisher” would lie below it and is left out. */
const PREVIOUS_PLACE_LABEL_DISTANCE_PX = 70;

/** An arrow key moves the place by this fraction of the visible stretch; with Shift by all of it. */
const KEY_STEP_VISIBLE_DURATION_FRACTION = 0.1;

/** The keys on the strip and the place each leads to. */
const PLACE_KEY_TARGETS = {
  ArrowLeft: ({ anchorPlaceOffsetMs, stepDurationMs }) => anchorPlaceOffsetMs - stepDurationMs,
  ArrowRight: ({ anchorPlaceOffsetMs, stepDurationMs }) => anchorPlaceOffsetMs + stepDurationMs,
  Home: ({ anchorPlaceLimits }) => anchorPlaceLimits.startPlaceOffsetMs,
  End: ({ anchorPlaceLimits }) => anchorPlaceLimits.endPlaceOffsetMs,
} as const satisfies Record<
  string,
  (place: { anchorPlaceOffsetMs: number; stepDurationMs: number; anchorPlaceLimits: AnchorPlaceRange }) => number
>;

/**
 * The strip of `AnchorPlaceStrip`, the slider: both recordings small, each in its half (`AnchorPlaceLane`), and over
 * them the frame, the mark and the place the anchor ties so far. ← → go a tenth of the view, with Shift a whole one,
 * Home and End to where the shared stretch starts and ends; with Mod or Alt a key is a command's
 * (what the pointer does: `useStripPointerHandlers`).
 */
export function AnchorPlaceSlider(props: AnchorPlaceSliderProps) {
  const { t } = useLingui();
  const { anchorRefinement, anchorPlaceOffsetMs, refinementOffsetMs, envelopes, stripView, stripSize, observeStrip } =
    props;
  const { stripRange } = stripView;
  const { referencePoint, deviceClockPoint } = anchorRefinement;
  const refinedDeviceClockPoint: AnchorPoint = {
    source: deviceClockPoint.source,
    atMediaMs: deviceClockPoint.atMediaMs + refinementOffsetMs,
  };
  const pointerHandlers = useStripPointerHandlers(props, stripView);
  const sliderProps = useSliderProps(props);
  return (
    <div className={styles.anchorPlaceSlider}>
      {anchorPlaceOffsetMs !== 0 && <PreviousPlaceLabel stripView={stripView} />}
      {/* An element with the role, not `<input type="range">`: the sound of both recordings is what is pointed at, and
          the input would draw a track and a thumb of its own. */}
      <div
        {...sliderProps}
        {...pointerHandlers}
        ref={observeStrip}
        className={styles.strip}
        {...getSharedTooltipProps(
          t({
            comment: "Tooltip of the strip above the waveforms of fine alignment",
            message: "Andere Stelle wählen. Die Aufnahmen bleiben zueinander, wie sie liegen.",
          }),
        )}
      >
        <AnchorPlaceLane
          {...getMediaRangeOfPlaces(referencePoint, stripRange)}
          envelope={envelopes.reference}
          durationMs={referencePoint.source.durationMs}
          isMoved={false}
          stripSize={stripSize}
        />
        <AnchorPlaceLane
          {...getMediaRangeOfPlaces(refinedDeviceClockPoint, stripRange)}
          envelope={envelopes.deviceClock}
          durationMs={deviceClockPoint.source.durationMs}
          isMoved
          stripSize={stripSize}
        />
        <PlaceMarks stripView={stripView} />
      </div>
    </div>
  );
}

/** What lies over both recordings: the frame around the visible stretch, the place with its mark, and the previous one. */
function PlaceMarks({ stripView }: { stripView: StripView }) {
  const { stripRange, anchorPlaceOffsetMs, placeFrame } = stripView;
  const placeStripFraction = getStripFraction(stripRange, anchorPlaceOffsetMs);
  return (
    <>
      {anchorPlaceOffsetMs !== 0 && (
        <span
          className={styles.previousPlaceLine}
          style={toCSSVars({ "strip-fraction": formatPercent(getStripFraction(stripRange, 0)) })}
        />
      )}
      <span
        className={styles.visiblePart}
        style={toCSSVars({ "part-left": `${placeFrame.leftPx}px`, "part-width": `${placeFrame.widthPx}px` })}
      />
      <span className={styles.placeLine} style={toCSSVars({ "strip-fraction": formatPercent(placeStripFraction) })} />
      <span
        {...PLACE_MARK_PROPS}
        className={styles.placeMark}
        style={toCSSVars({ "strip-fraction": formatPercent(placeStripFraction) })}
      >
        <Icon name="anchor" className={styles.placeMarkIcon} />
      </span>
    </>
  );
}

/** “bisher” above the dashed line at the place the anchor ties so far; left out where the mark would cover it. */
function PreviousPlaceLabel({ stripView }: { stripView: StripView }) {
  const { stripRange, anchorPlaceOffsetMs, stripWidthPx } = stripView;
  const previousStripFraction = getStripFraction(stripRange, 0);
  const distancePx = Math.abs(getStripFraction(stripRange, anchorPlaceOffsetMs) - previousStripFraction) * stripWidthPx;
  if (distancePx < PREVIOUS_PLACE_LABEL_DISTANCE_PX) return null;
  return (
    <small
      className={styles.previousPlaceLabel}
      style={toCSSVars({ "strip-fraction": formatPercent(previousStripFraction) })}
    >
      <Trans comment="Above the strip in fine alignment, at a dashed line: the place the anchor ties as it is stored, before another was chosen">
        bisher
      </Trans>
    </small>
  );
}

/**
 * What makes the strip a slider: its role, its name, the keys, and the place in words. The value counts in ms from
 * where the shared stretch starts.
 */
function useSliderProps(props: AnchorPlaceSliderProps) {
  const { t, i18n } = useLingui();
  const { anchorPlaceOffsetMs, anchorPlaceLimits, visibleDurationMs, onChoosePlace } = props;
  const { source, atMediaMs } = props.anchorRefinement.referencePoint;
  const placeMediaMs = atMediaMs + anchorPlaceOffsetMs;
  // Fine enough that every step of the arrow keys is heard.
  const fractionDigits = visibleDurationMs < SECOND_DURATION_MS ? 2 : 1;
  const mediaPlaceDigits = formatDurationDigits(placeMediaMs, { fractionDigits, locale: i18n.locale });
  const referenceLabel = source.label;
  const mediaPlaceText = t({
    comment:
      "The place an anchor ties, for a recording whose time of day is not known; {mediaPlaceDigits}: how far into the recording, like 6:10; {referenceLabel}: short label of the recording",
    message: `${mediaPlaceDigits} in ${referenceLabel}`,
  });
  const plainTimeString =
    source.startPlainDateTimeMs === null ? null : toPlainTimeString(source.startPlainDateTimeMs + placeMediaMs);
  return {
    ...OWN_ARROW_KEYS_PROPS,
    id: props.sliderId,
    role: "slider",
    tabIndex: 0,
    "aria-orientation": "horizontal",
    "aria-label": t({
      comment: "Name of the strip above the waveforms of fine alignment, a slider",
      message: "Stelle, an der beide Aufnahmen verankert sind",
    }),
    "aria-valuemin": 0,
    "aria-valuemax": anchorPlaceLimits.endPlaceOffsetMs - anchorPlaceLimits.startPlaceOffsetMs,
    "aria-valuenow": anchorPlaceOffsetMs - anchorPlaceLimits.startPlaceOffsetMs,
    "aria-valuetext":
      plainTimeString === null
        ? mediaPlaceText
        : t({
            comment:
              "Value of the strip in fine alignment; {plainTimeString}: time of day, hh:mm:ss; {mediaPlaceText}: the same place in the recording, like “10:21,3 in A-01”",
            message: `${plainTimeString} Uhr, ${mediaPlaceText}`,
          }),
    onKeyDown: (event: KeyboardEvent<HTMLDivElement>) => {
      const isCommandKey = event.ctrlKey || event.metaKey || event.altKey;
      if (isCommandKey || !Object.hasOwn(PLACE_KEY_TARGETS, event.key)) return;
      event.preventDefault();
      const stepDurationMs = visibleDurationMs * (event.shiftKey ? 1 : KEY_STEP_VISIBLE_DURATION_FRACTION);
      const getTargetPlaceOffsetMs = PLACE_KEY_TARGETS[event.key as keyof typeof PLACE_KEY_TARGETS];
      onChoosePlace(getTargetPlaceOffsetMs({ anchorPlaceOffsetMs, stepDurationMs, anchorPlaceLimits }));
    },
  } as const;
}
