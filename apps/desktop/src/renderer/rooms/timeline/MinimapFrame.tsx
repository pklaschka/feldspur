import { useLingui } from "@lingui/react/macro";
import { useEffect, useRef, type KeyboardEvent } from "react";
import { OWN_ARROW_KEYS_PROPS } from "../../commands/index.ts";
import { formatPercent, getPlainDateTimeMsAtAxisFraction, formatMoment, type AxisRange } from "../../session/index.ts";
import type { TimelineViewport } from "./timelineViewport.ts";
import styles from "./MinimapFrame.module.css";

/** Properties of `MinimapFrame`. */
export interface MinimapFrameProps {
  axisRange: AxisRange;
  viewport: TimelineViewport;
  /** Id of the scrolling element of the tracks, which the frame moves. */
  timelineId: string;
}

/** The arrow keys move the frame by this fraction of its own length. */
const KEY_STEP_FRAME_FRACTION = 0.1;

/**
 * The keys on the frame and where each puts its start, from where the frame starts and how long it is (axis fractions).
 */
const FRAME_KEY_TARGETS = {
  ArrowLeft: (startAxisFraction, lengthAxisFraction) =>
    startAxisFraction - lengthAxisFraction * KEY_STEP_FRAME_FRACTION,
  ArrowRight: (startAxisFraction, lengthAxisFraction) =>
    startAxisFraction + lengthAxisFraction * KEY_STEP_FRAME_FRACTION,
  Home: () => 0,
  End: (_startAxisFraction, lengthAxisFraction) => 1 - lengthAxisFraction,
} as const satisfies Record<string, (startAxisFraction: number, lengthAxisFraction: number) => number>;

/**
 * The frame on the minimap (`TimelineMinimap`) around the part the tracks show. It is the tracks' scrollbar: ← → Home
 * End on it scroll them (dragging it and clicking beside it are heard on the whole line, `startMinimapFrameDrag`). It
 * follows zoom and scrolling without React drawing anew: the controller says so, the element is written to.
 */
export function MinimapFrame(props: MinimapFrameProps) {
  const { t } = useLingui();
  const { viewport } = props;
  const frameRef = useFrameFollowingViewport(viewport, props.axisRange);
  const onFrameKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (!Object.hasOwn(FRAME_KEY_TARGETS, event.key)) return;
    event.preventDefault();
    const { viewportStartAxisFraction, viewportLengthAxisFraction } = viewport.getSnapshot();
    const getTargetAxisFraction = FRAME_KEY_TARGETS[event.key as keyof typeof FRAME_KEY_TARGETS];
    viewport.scrollToAxisFraction(getTargetAxisFraction(viewportStartAxisFraction, viewportLengthAxisFraction));
  };
  return (
    <div
      ref={frameRef}
      className={styles.minimapFrame}
      role="scrollbar"
      tabIndex={0}
      aria-controls={props.timelineId}
      aria-orientation="horizontal"
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={0}
      aria-label={t({
        comment: "Name of the frame on the minimap that marks and moves the visible part of the time axis",
        message: "Sichtbarer Ausschnitt der Zeitachse",
      })}
      onKeyDown={onFrameKeyDown}
      {...OWN_ARROW_KEYS_PROPS}
    />
  );
}

/**
 * Keeps the frame on the part the tracks show, without React drawing anew: on every change of the controller, its
 * place and width as variables, and as a scrollbar how far it stands and which times it shows.
 *
 * @returns The ref for the frame.
 */
function useFrameFollowingViewport(viewport: TimelineViewport, axisRange: AxisRange) {
  const { i18n, t } = useLingui();
  const frameRef = useRef<HTMLDivElement>(null);
  // Syncs the frame's place, width and value with the zoom and scroll position, which live outside React.
  useEffect(() => {
    const writeFrame = () => {
      const { viewportStartAxisFraction, viewportLengthAxisFraction } = viewport.getSnapshot();
      const frameElement = frameRef.current;
      if (!frameElement) return;
      frameElement.style.setProperty("--viewport-start-axis-fraction", formatPercent(viewportStartAxisFraction));
      frameElement.style.setProperty(
        "--viewport-length-axis-fraction",
        formatPercent(Math.min(1, viewportLengthAxisFraction)),
      );
      const hiddenAxisFraction = 1 - viewportLengthAxisFraction;
      const scrollbarValueNow =
        hiddenAxisFraction <= 0 ? 0 : Math.round((viewportStartAxisFraction / hiddenAxisFraction) * 100);
      frameElement.setAttribute("aria-valuenow", String(scrollbarValueNow));
      const visibleStartMoment = formatMoment(
        getPlainDateTimeMsAtAxisFraction(axisRange, viewportStartAxisFraction),
        axisRange,
        i18n.locale,
      );
      const visibleEndMoment = formatMoment(
        getPlainDateTimeMsAtAxisFraction(
          axisRange,
          Math.min(1, viewportStartAxisFraction + viewportLengthAxisFraction),
        ),
        axisRange,
        i18n.locale,
      );
      const scrollbarValueText = t({
        comment:
          "Read out for the frame on the minimap: which part of the time axis the tracks show; {visibleStartMoment}, {visibleEndMoment}: times like 10:15, with the day in front (14.09. 10:15) if the session lies on several days",
        message: `Sichtbar von ${visibleStartMoment} bis ${visibleEndMoment}`,
      });
      frameElement.setAttribute("aria-valuetext", scrollbarValueText);
    };
    writeFrame();
    return viewport.subscribe(writeFrame);
  }, [viewport, axisRange, i18n, t]);
  return frameRef;
}
