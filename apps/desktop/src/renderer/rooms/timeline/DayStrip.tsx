import { useLingui } from "@lingui/react/macro";
import { toPlainTimeString } from "@feldspur/core/time";
import { memo, useEffect, useRef, type KeyboardEvent, type PointerEvent, type ReactNode } from "react";
import { Icon, toCSSVars } from "../../ui/index.ts";
import {
  getOverviewTickStepDurationMs,
  getTickPlainDateTimeMsList,
  getShare,
  toPercent,
  type AxisRange,
} from "./axis.ts";
import type { AxisView } from "./axisView.ts";
import type { Track } from "./tracks.ts";
import styles from "./DayStrip.module.css";

/** The arrow keys move the frame by this share of its own length. */
const KEY_STEP_SHARE = 0.1;
/** Hours and minutes of a time on the strip: “10:00”. */
const toHourMinute = (plainDateTimeMs: number) => toPlainTimeString(plainDateTimeMs).slice(0, 5);

/** The share of the strip's line that lies under the pointer. */
function getPointerShare(event: globalThis.PointerEvent, lane: HTMLElement): number {
  const box = lane.getBoundingClientRect();
  return box.width === 0 ? 0 : (event.clientX - box.left) / box.width;
}

/** Properties of `DayStrip`. */
export interface DayStripProps {
  tracks: readonly Track[];
  range: AxisRange;
  /** From when to when the session's content reaches, for the times in front of the strip. */
  span: AxisRange;
  axisView: AxisView;
  /** Id of the scrolling element of the tracks, which the frame moves. */
  lanesId: string;
}

/**
 * The day strip above the time axis: the whole session in one narrow line, with a thin bar per recording and a dot
 * per photo, the hours as ticks and, in front, from when to when the session reaches. A frame marks the part the
 * tracks below show; dragging it, clicking beside it or the arrow keys on it scroll the tracks (it is their
 * scrollbar).
 */
export function DayStrip(props: DayStripProps) {
  const { t } = useLingui();
  const { range, axisView } = props;
  const fromTime = toHourMinute(props.span.startPlainDateTimeMs);
  const toTime = toHourMinute(props.span.endPlainDateTimeMs);
  return (
    <div className={styles.dayStrip}>
      <p
        className={styles.span}
        aria-label={t({
          comment: "Read out for the times in front of the day strip; {fromTime}, {toTime}: times of day, hh:mm",
          message: `Der Einsatz reicht von ${fromTime} bis ${toTime}`,
        })}
      >
        <Icon name="clock" />
        {fromTime} – {toTime}
      </p>
      <DayWindow axisView={axisView} lanesId={props.lanesId}>
        <DayMarks tracks={props.tracks} range={range} />
      </DayWindow>
    </div>
  );
}

/**
 * The line of the day strip with the frame around the part the tracks show. The frame is the tracks' scrollbar:
 * dragging it, clicking beside it, and ← → Home End on it scroll them. It follows zoom and scrolling without React
 * drawing anew: the controller says so, the element is written to.
 */
// long-function: pointer and keys both move the one frame and share its reading of the controller
function DayWindow(props: Pick<DayStripProps, "axisView" | "lanesId"> & { children: ReactNode }) {
  const { t } = useLingui();
  const { axisView } = props;
  const frame = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const write = () => {
      const { windowStartShare, windowLengthShare } = axisView.getSnapshot();
      const element = frame.current;
      if (!element) return;
      element.style.setProperty("--window-start", toPercent(windowStartShare));
      element.style.setProperty("--window-length", toPercent(Math.min(1, windowLengthShare)));
      const hiddenShare = 1 - windowLengthShare;
      element.ariaValueNow = String(hiddenShare <= 0 ? 0 : Math.round((windowStartShare / hiddenShare) * 100));
    };
    write();
    return axisView.subscribe(write);
  }, [axisView]);

  const onLanePointerDown = (event: PointerEvent<HTMLDivElement>) => {
    const { windowStartShare, windowLengthShare } = axisView.getSnapshot();
    const pointerShare = getPointerShare(event.nativeEvent, event.currentTarget);
    const isOnFrame = pointerShare >= windowStartShare && pointerShare <= windowStartShare + windowLengthShare;
    // A click beside the frame brings its middle there; from then on it is dragged like the frame itself.
    const grabbedAtShare = isOnFrame ? pointerShare - windowStartShare : windowLengthShare / 2;
    const lane = event.currentTarget;
    const dragTo = (moved: globalThis.PointerEvent) =>
      axisView.scrollToShare(getPointerShare(moved, lane) - grabbedAtShare);
    dragTo(event.nativeEvent);
    lane.setPointerCapture(event.pointerId);
    lane.addEventListener("pointermove", dragTo);
    lane.addEventListener("pointerup", () => lane.removeEventListener("pointermove", dragTo), { once: true });
  };
  const onFrameKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    const { windowStartShare, windowLengthShare } = axisView.getSnapshot();
    const stepShare = windowLengthShare * KEY_STEP_SHARE;
    const targetShare = {
      ArrowLeft: windowStartShare - stepShare,
      ArrowRight: windowStartShare + stepShare,
      Home: 0,
      End: 1 - windowLengthShare,
    }[event.key];
    if (targetShare === undefined) return;
    event.preventDefault();
    axisView.scrollToShare(targetShare);
  };
  return (
    <div className={styles.lane} onPointerDown={onLanePointerDown}>
      {props.children}
      <div
        ref={frame}
        className={styles.frame}
        role="scrollbar"
        tabIndex={0}
        aria-controls={props.lanesId}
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
      {getTickPlainDateTimeMsList(range, getOverviewTickStepDurationMs(range)).map((tick) => (
        <span key={tick} className={styles.tick} style={toCSSVars({ at: toPercent(getShare(range, tick)) })}>
          {toHourMinute(tick)}
        </span>
      ))}
      {tracks.flatMap((track) =>
        track.laneItems.map((item) =>
          item.kind === "diaryEntry" ? null : (
            <i
              key={item.id}
              className={item.kind === "recording" ? styles.bar : styles.dot}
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
