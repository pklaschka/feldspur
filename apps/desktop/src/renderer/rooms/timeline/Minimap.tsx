import { useLingui } from "@lingui/react/macro";
import { memo, useEffect, useRef, type KeyboardEvent, type PointerEvent, type ReactNode } from "react";
import { Icon, toCSSVars } from "../../ui/index.ts";
import {
  getOverviewTickStepDurationMs,
  getPlainDateTimeMsAtAxisFraction,
  getAxisFraction,
  getTickPlainDateTimeMsList,
  toHourMinutePlainTimeString,
  formatPercent,
  type AxisRange,
} from "./axis.ts";
import type { TimelineViewport } from "./timelineViewport.ts";
import { Playhead } from "./Playhead.tsx";
import type { Track } from "./tracks.ts";
import styles from "./Minimap.module.css";

/** The arrow keys move the frame by this fraction of its own length. */
const KEY_STEP_FRAME_FRACTION = 0.1;

/** The keys on the frame and where each puts its start, from where the frame starts and how long it is (axis fractions). */
const FRAME_KEY_TARGETS = {
  ArrowLeft: (startAxisFraction, lengthAxisFraction) =>
    startAxisFraction - lengthAxisFraction * KEY_STEP_FRAME_FRACTION,
  ArrowRight: (startAxisFraction, lengthAxisFraction) =>
    startAxisFraction + lengthAxisFraction * KEY_STEP_FRAME_FRACTION,
  Home: () => 0,
  End: (_startAxisFraction, lengthAxisFraction) => 1 - lengthAxisFraction,
} as const satisfies Record<string, (startAxisFraction: number, lengthAxisFraction: number) => number>;

/** The fraction of the minimap's line that lies under the pointer. */
function getPointerAxisFraction(event: globalThis.PointerEvent, minimapLine: HTMLElement): number {
  const minimapLineBox = minimapLine.getBoundingClientRect();
  return minimapLineBox.width === 0 ? 0 : (event.clientX - minimapLineBox.left) / minimapLineBox.width;
}

/** Properties of `Minimap`. */
export interface MinimapProps {
  tracks: readonly Track[];
  axisRange: AxisRange;
  /** From when to when the session's content reaches, for the times in front of the strip. */
  contentRange: AxisRange;
  viewport: TimelineViewport;
  /** Id of the scrolling element of the tracks, which the frame moves. */
  timelineId: string;
}

/**
 * The minimap above the time axis: the whole session in one narrow line, with a thin bar per recording and a
 * diamond per photo, the hours as ticks and, in front, from when to when the session reaches. A frame marks the part
 * the tracks below show; dragging it, clicking beside it or the arrow keys on it scroll the tracks (it is their
 * scrollbar).
 */
export function Minimap(props: MinimapProps) {
  const { t } = useLingui();
  const { axisRange, viewport } = props;
  const startPlainTimeString = toHourMinutePlainTimeString(props.contentRange.startPlainDateTimeMs);
  const endPlainTimeString = toHourMinutePlainTimeString(props.contentRange.endPlainDateTimeMs);
  return (
    <div className={styles.minimap}>
      <p className={styles.sessionTimes}>
        <Icon name="clock" />
        <span data-visually-hidden>
          {t({
            comment:
              "Read out for the times in front of the minimap; {startPlainTimeString}, {endPlainTimeString}: times, hh:mm",
            message: `Der Einsatz reicht von ${startPlainTimeString} bis ${endPlainTimeString}`,
          })}
        </span>
        <span aria-hidden="true">
          {startPlainTimeString} – {endPlainTimeString}
        </span>
      </p>
      <MinimapLine axisRange={axisRange} viewport={viewport} timelineId={props.timelineId}>
        <MinimapMarks tracks={props.tracks} axisRange={axisRange} />
        <Playhead axisRange={axisRange} />
      </MinimapLine>
    </div>
  );
}

/**
 * The line of the minimap with the frame around the part the tracks show. The frame is the tracks' scrollbar:
 * dragging it, clicking beside it, and ← → Home End on it scroll them. It follows zoom and scrolling without React
 * drawing anew: the controller says so, the element is written to.
 */
function MinimapLine(props: Pick<MinimapProps, "axisRange" | "viewport" | "timelineId"> & { children: ReactNode }) {
  const { t } = useLingui();
  const { viewport } = props;
  const frameRef = useFrameFollowingViewport(viewport, props.axisRange);
  const onMinimapLinePointerDown = (event: PointerEvent<HTMLDivElement>) => {
    if (event.button === 0) startFrameDrag(event, viewport);
  };
  const onFrameKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (!Object.hasOwn(FRAME_KEY_TARGETS, event.key)) return;
    event.preventDefault();
    const { viewportStartAxisFraction, viewportLengthAxisFraction } = viewport.getSnapshot();
    const getTargetAxisFraction = FRAME_KEY_TARGETS[event.key as keyof typeof FRAME_KEY_TARGETS];
    viewport.scrollToAxisFraction(getTargetAxisFraction(viewportStartAxisFraction, viewportLengthAxisFraction));
  };
  return (
    <div className={styles.line} onPointerDown={onMinimapLinePointerDown}>
      {props.children}
      <div
        ref={frameRef}
        className={styles.frame}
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
      />
    </div>
  );
}

/**
 * Keeps the frame on the part the tracks show, without React drawing anew: on every change of the controller, its
 * place and width as variables, and as a scrollbar how far it stands and which times it shows.
 *
 * @returns The ref for the frame.
 */
function useFrameFollowingViewport(viewport: MinimapProps["viewport"], axisRange: AxisRange) {
  const { t } = useLingui();
  const frameRef = useRef<HTMLDivElement>(null);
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
      const visibleStartPlainTimeString = toHourMinutePlainTimeString(
        getPlainDateTimeMsAtAxisFraction(axisRange, viewportStartAxisFraction),
      );
      const visibleEndPlainTimeString = toHourMinutePlainTimeString(
        getPlainDateTimeMsAtAxisFraction(
          axisRange,
          Math.min(1, viewportStartAxisFraction + viewportLengthAxisFraction),
        ),
      );
      const scrollbarValueText = t({
        comment:
          "Read out for the frame on the minimap: which part of the time axis the tracks show; {visibleStartPlainTimeString}, {visibleEndPlainTimeString}: times, hh:mm",
        message: `Sichtbar von ${visibleStartPlainTimeString} bis ${visibleEndPlainTimeString}`,
      });
      frameElement.setAttribute("aria-valuetext", scrollbarValueText);
    };
    writeFrame();
    return viewport.subscribe(writeFrame);
  }, [viewport, axisRange, t]);
  return frameRef;
}

/**
 * Drags the frame from a press on the line: on the frame it moves from where it was grabbed, beside it the frame's
 * middle jumps there first. The drag ends when the line loses the pointer.
 */
function startFrameDrag(event: PointerEvent<HTMLDivElement>, viewport: MinimapProps["viewport"]) {
  const { viewportStartAxisFraction, viewportLengthAxisFraction } = viewport.getSnapshot();
  const pointerAxisFraction = getPointerAxisFraction(event.nativeEvent, event.currentTarget);
  const isOnFrame =
    pointerAxisFraction >= viewportStartAxisFraction &&
    pointerAxisFraction <= viewportStartAxisFraction + viewportLengthAxisFraction;
  // A click beside the frame brings its middle there; from then on it is dragged like the frame itself.
  const grabbedAtAxisFraction = isOnFrame
    ? pointerAxisFraction - viewportStartAxisFraction
    : viewportLengthAxisFraction / 2;
  const minimapLine = event.currentTarget;
  const dragTo = (movedEvent: globalThis.PointerEvent) =>
    viewport.scrollToAxisFraction(getPointerAxisFraction(movedEvent, minimapLine) - grabbedAtAxisFraction);
  dragTo(event.nativeEvent);
  minimapLine.setPointerCapture(event.pointerId);
  const dragAbortController = new AbortController();
  minimapLine.addEventListener("pointermove", dragTo, { signal: dragAbortController.signal });
  // The capture is lost after `pointerup` and after `pointercancel` alike (or when the browser takes it away), so
  // the drag ends in every case.
  minimapLine.addEventListener("lostpointercapture", () => dragAbortController.abort(), {
    signal: dragAbortController.signal,
  });
}

/**
 * What the minimap draws of the session: the hours and one mark per file. Kept apart and in `memo`, so that
 * nothing of it is drawn anew while the frame moves.
 */
const MinimapMarks = memo(function MinimapMarks({
  tracks,
  axisRange,
}: {
  tracks: readonly Track[];
  axisRange: AxisRange;
}) {
  return (
    <div className={styles.marks} aria-hidden="true">
      {getTickPlainDateTimeMsList(axisRange, getOverviewTickStepDurationMs(axisRange)).map((tickPlainDateTimeMs) => (
        <span
          key={tickPlainDateTimeMs}
          className={styles.tick}
          style={toCSSVars({ "axis-fraction": formatPercent(getAxisFraction(axisRange, tickPlainDateTimeMs)) })}
        >
          {toHourMinutePlainTimeString(tickPlainDateTimeMs)}
        </span>
      ))}
      {tracks.flatMap((track) =>
        track.timelineItems.map((timelineItem) =>
          timelineItem.kind === "diaryEntry" ? null : (
            <span
              key={timelineItem.id}
              className={timelineItem.kind === "recording" ? styles.recordingMark : styles.momentMark}
              data-kind={timelineItem.source.kind}
              style={toCSSVars({
                "axis-fraction": formatPercent(timelineItem.startAxisFraction),
                "length-axis-fraction":
                  timelineItem.kind === "recording" ? formatPercent(timelineItem.lengthAxisFraction) : undefined,
              })}
            />
          ),
        ),
      )}
    </div>
  );
});
