import { useLingui } from "@lingui/react/macro";
import { memo, useEffect, useRef, type KeyboardEvent, type PointerEvent, type ReactNode } from "react";
import { Icon, toCSSVars } from "../../ui/index.ts";
import {
  getOverviewTickStepDurationMs,
  getPlainDateTimeMsAtShare,
  getShare,
  getTickPlainDateTimeMsList,
  toHourMinutePlainTimeString,
  toPercent,
  type AxisRange,
} from "./axis.ts";
import type { AxisView } from "./axisView.ts";
import { Playhead } from "./Playhead.tsx";
import type { Track } from "./tracks.ts";
import styles from "./DayStrip.module.css";

/** The arrow keys move the frame by this share of its own length. */
const KEY_STEP_SHARE = 0.1;

/** The keys on the frame and where each puts its start, from where the frame starts and how long it is (shares). */
const FRAME_KEY_TARGETS = {
  ArrowLeft: (startShare, lengthShare) => startShare - lengthShare * KEY_STEP_SHARE,
  ArrowRight: (startShare, lengthShare) => startShare + lengthShare * KEY_STEP_SHARE,
  Home: () => 0,
  End: (_startShare, lengthShare) => 1 - lengthShare,
} as const satisfies Record<string, (startShare: number, lengthShare: number) => number>;

/** The share of the strip's line that lies under the pointer. */
function getPointerShare(event: globalThis.PointerEvent, stripLine: HTMLElement): number {
  const stripLineBox = stripLine.getBoundingClientRect();
  return stripLineBox.width === 0 ? 0 : (event.clientX - stripLineBox.left) / stripLineBox.width;
}

/** Properties of `DayStrip`. */
export interface DayStripProps {
  tracks: readonly Track[];
  range: AxisRange;
  /** From when to when the session's content reaches, for the times in front of the strip. */
  contentSpan: AxisRange;
  axisView: AxisView;
  /** Id of the scrolling element of the tracks, which the frame moves. */
  trackListId: string;
}

/**
 * The day strip above the time axis: the whole session in one narrow line, with a thin bar per recording and a
 * diamond per photo, the hours as ticks and, in front, from when to when the session reaches. A frame marks the part
 * the tracks below show; dragging it, clicking beside it or the arrow keys on it scroll the tracks (it is their
 * scrollbar).
 */
export function DayStrip(props: DayStripProps) {
  const { t } = useLingui();
  const { range, axisView } = props;
  const startPlainTimeString = toHourMinutePlainTimeString(props.contentSpan.startPlainDateTimeMs);
  const endPlainTimeString = toHourMinutePlainTimeString(props.contentSpan.endPlainDateTimeMs);
  return (
    <div className={styles.dayStrip}>
      <p className={styles.sessionTimes}>
        <Icon name="clock" />
        <span data-visually-hidden>
          {t({
            comment:
              "Read out for the times in front of the day strip; {startPlainTimeString}, {endPlainTimeString}: times, hh:mm",
            message: `Der Einsatz reicht von ${startPlainTimeString} bis ${endPlainTimeString}`,
          })}
        </span>
        <span aria-hidden="true">
          {startPlainTimeString} – {endPlainTimeString}
        </span>
      </p>
      <StripLine range={range} axisView={axisView} trackListId={props.trackListId}>
        <DayMarks tracks={props.tracks} range={range} />
        <Playhead range={range} />
      </StripLine>
    </div>
  );
}

/**
 * The line of the day strip with the frame around the part the tracks show. The frame is the tracks' scrollbar:
 * dragging it, clicking beside it, and ← → Home End on it scroll them. It follows zoom and scrolling without React
 * drawing anew: the controller says so, the element is written to.
 */
// long-function: pointer and keys both move the one frame and share its reading of the controller
function StripLine(props: Pick<DayStripProps, "range" | "axisView" | "trackListId"> & { children: ReactNode }) {
  const { t } = useLingui();
  const { range, axisView } = props;
  const frame = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const writeFrame = () => {
      const { windowStartShare, windowLengthShare } = axisView.getSnapshot();
      const element = frame.current;
      if (!element) return;
      element.style.setProperty("--window-start", toPercent(windowStartShare));
      element.style.setProperty("--window-length", toPercent(Math.min(1, windowLengthShare)));
      const hiddenShare = 1 - windowLengthShare;
      const scrollbarValueNow = hiddenShare <= 0 ? 0 : Math.round((windowStartShare / hiddenShare) * 100);
      element.setAttribute("aria-valuenow", String(scrollbarValueNow));
      const visibleStartPlainTimeString = toHourMinutePlainTimeString(
        getPlainDateTimeMsAtShare(range, windowStartShare),
      );
      const visibleEndPlainTimeString = toHourMinutePlainTimeString(
        getPlainDateTimeMsAtShare(range, Math.min(1, windowStartShare + windowLengthShare)),
      );
      const scrollbarValueText = t({
        comment:
          "Read out for the frame on the day strip: which part of the time axis the tracks show; {visibleStartPlainTimeString}, {visibleEndPlainTimeString}: times, hh:mm",
        message: `Sichtbar von ${visibleStartPlainTimeString} bis ${visibleEndPlainTimeString}`,
      });
      element.setAttribute("aria-valuetext", scrollbarValueText);
    };
    writeFrame();
    return axisView.subscribe(writeFrame);
  }, [axisView, range, t]);

  const onStripLinePointerDown = (event: PointerEvent<HTMLDivElement>) => {
    if (event.button !== 0) return;
    const { windowStartShare, windowLengthShare } = axisView.getSnapshot();
    const pointerShare = getPointerShare(event.nativeEvent, event.currentTarget);
    const isOnFrame = pointerShare >= windowStartShare && pointerShare <= windowStartShare + windowLengthShare;
    // A click beside the frame brings its middle there; from then on it is dragged like the frame itself.
    const grabbedAtShare = isOnFrame ? pointerShare - windowStartShare : windowLengthShare / 2;
    const stripLine = event.currentTarget;
    const dragTo = (moved: globalThis.PointerEvent) =>
      axisView.scrollToShare(getPointerShare(moved, stripLine) - grabbedAtShare);
    dragTo(event.nativeEvent);
    stripLine.setPointerCapture(event.pointerId);
    const drag = new AbortController();
    stripLine.addEventListener("pointermove", dragTo, { signal: drag.signal });
    // The capture is lost after `pointerup` and after `pointercancel` alike (or when the browser takes it away), so
    // the drag ends in every case.
    stripLine.addEventListener("lostpointercapture", () => drag.abort(), { signal: drag.signal });
  };
  const onFrameKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (!Object.hasOwn(FRAME_KEY_TARGETS, event.key)) return;
    event.preventDefault();
    const { windowStartShare, windowLengthShare } = axisView.getSnapshot();
    const getTargetShare = FRAME_KEY_TARGETS[event.key as keyof typeof FRAME_KEY_TARGETS];
    axisView.scrollToShare(getTargetShare(windowStartShare, windowLengthShare));
  };
  return (
    <div className={styles.stripLine} onPointerDown={onStripLinePointerDown}>
      {props.children}
      <div
        ref={frame}
        className={styles.frame}
        role="scrollbar"
        tabIndex={0}
        aria-controls={props.trackListId}
        aria-orientation="horizontal"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={0}
        aria-label={t({
          comment: "Name of the frame on the day strip that marks and moves the visible part of the time axis",
          message: "Sichtbarer Ausschnitt der Zeitachse",
        })}
        onKeyDown={onFrameKeyDown}
      />
    </div>
  );
}

/**
 * What the day strip draws of the session: the hours and one mark per file. Kept apart and in `memo`, so that
 * nothing of it is drawn anew while the frame moves.
 */
const DayMarks = memo(function DayMarks({ tracks, range }: { tracks: readonly Track[]; range: AxisRange }) {
  return (
    <div className={styles.marks} aria-hidden="true">
      {getTickPlainDateTimeMsList(range, getOverviewTickStepDurationMs(range)).map((tickPlainDateTimeMs) => (
        <span
          key={tickPlainDateTimeMs}
          className={styles.tick}
          style={toCSSVars({ at: toPercent(getShare(range, tickPlainDateTimeMs)) })}
        >
          {toHourMinutePlainTimeString(tickPlainDateTimeMs)}
        </span>
      ))}
      {tracks.flatMap((track) =>
        track.laneItems.map((item) =>
          item.kind === "diaryEntry" ? null : (
            <span
              key={item.id}
              className={item.kind === "recording" ? styles.recordingMark : styles.momentMark}
              data-kind={item.row.kind}
              style={toCSSVars({
                at: toPercent(item.startShare),
                length: item.kind === "recording" ? toPercent(item.lengthShare) : undefined,
              })}
            />
          ),
        ),
      )}
    </div>
  );
});
