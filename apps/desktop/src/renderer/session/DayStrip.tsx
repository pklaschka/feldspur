import { useLingui } from "@lingui/react/macro";
import { memo, type PointerEvent, type ReactNode } from "react";
import { Icon, toCSSVars } from "../ui/index.ts";
import {
  formatPercent,
  getAxisFraction,
  getAxisRangeAround,
  getOverviewTickStepDurationMs,
  getTickPlainDateTimeMsList,
  toHourMinutePlainTimeString,
  type AxisRange,
} from "./axisRange.ts";
import type { DayStripBar, DayStripDot } from "./dayStripMarks.ts";
import { Playhead } from "./Playhead.tsx";
import { SeekableDayStripLine, type DayStripSeekDirection } from "./SeekableDayStripLine.tsx";
import styles from "./DayStrip.module.css";

/** Properties of `DayStrip` in every use. */
interface DayStripContentProps {
  /** From when to when the session's content reaches (`getContentRange`): the times in front of the strip. */
  fromPlainDateTimeMs: number;
  toPlainDateTimeMs: number;
  /** One bar per recording (`getDayStripMarks`). */
  bars: readonly DayStripBar[];
  /** One dot per thing at a single moment, such as a photo (`getDayStripMarks`). */
  dots: readonly DayStripDot[];
  /**
   * Where the playhead stands, `null` for nowhere. Left out, the playhead follows the shared playback by itself, without
   * React drawing anew at every step; that is the way while something can play.
   */
  positionPlainDateTimeMs?: number | null;
}

/** Properties of `DayStrip`: either a click on the strip sets the time, or what lies on the strip takes the pointer. */
export type DayStripProps = DayStripContentProps &
  (
    | {
        /**
         * Hears the time a click, or a key on the strip, asks for; it may lie where nothing was recorded. A key that
         * steps from where the strip stands (the arrows, Page Up and Page Down) also says which way it stepped.
         */
        onSeek: (plainDateTimeMs: number, direction?: DayStripSeekDirection) => void;
        children?: undefined;
        onLinePointerDown?: undefined;
      }
    | {
        onSeek?: undefined;
        /** What lies over the marks, such as the frame around the part the time axis shows; placed in axis fractions. */
        children: ReactNode;
        /** A press anywhere on the line, on `children` too. */
        onLinePointerDown: (event: PointerEvent<HTMLDivElement>) => void;
      }
  );

/**
 * The strip with the whole session in one narrow line: a thin bar per recording and a diamond per photo, the hours as
 * ticks, the playhead and, in front, from when to when the session reaches. It spans the same stretch of time as the
 * time axis (`getAxisRange`). With `onSeek` the strip is a slider: a click or the arrow keys set the time. Without it,
 * `children` lie over the marks and the caller handles the pointer, as the frame on the minimap of the room “Zeitachse”.
 */
export function DayStrip(props: DayStripProps) {
  const { t } = useLingui();
  const { fromPlainDateTimeMs, toPlainDateTimeMs, bars, dots, positionPlainDateTimeMs, onSeek } = props;
  const contentRange = { startPlainDateTimeMs: fromPlainDateTimeMs, endPlainDateTimeMs: toPlainDateTimeMs };
  const axisRange = getAxisRangeAround(contentRange);
  const startPlainTimeString = toHourMinutePlainTimeString(fromPlainDateTimeMs);
  const endPlainTimeString = toHourMinutePlainTimeString(toPlainDateTimeMs);
  const marksAndPlayhead = (
    <>
      <DayStripMarks bars={bars} dots={dots} axisRange={axisRange} />
      <Playhead axisRange={axisRange} positionPlainDateTimeMs={positionPlainDateTimeMs} />
    </>
  );
  const seekTitle = t({
    comment: "Tooltip of the times in front of the strip that shows the whole session in one line",
    message: "Der ganze Einsatz. Ein Klick springt an die Uhrzeit.",
  });
  return (
    <div className={styles.dayStrip}>
      <p className={styles.sessionTimes} title={onSeek && seekTitle}>
        <Icon name="clock" />
        <span data-visually-hidden>
          {t({
            comment:
              "Read out for the times in front of the strip with the whole session; {startPlainTimeString}, {endPlainTimeString}: times, hh:mm",
            message: `Der Einsatz reicht von ${startPlainTimeString} bis ${endPlainTimeString}`,
          })}
        </span>
        <span aria-hidden="true">
          {startPlainTimeString} – {endPlainTimeString}
        </span>
      </p>
      {onSeek ? (
        <SeekableDayStripLine
          className={styles.line}
          axisRange={axisRange}
          contentRange={contentRange}
          positionPlainDateTimeMs={positionPlainDateTimeMs}
          onSeek={onSeek}
        >
          {marksAndPlayhead}
        </SeekableDayStripLine>
      ) : (
        <div className={styles.line} onPointerDown={props.onLinePointerDown}>
          {marksAndPlayhead}
          {props.children}
        </div>
      )}
    </div>
  );
}

/**
 * What the strip draws of the session: the hours and one mark per file. Kept apart and in `memo`, so that nothing of it
 * is drawn anew while the playhead or what lies on the strip moves.
 */
const DayStripMarks = memo(function DayStripMarks({
  bars,
  dots,
  axisRange,
}: Pick<DayStripContentProps, "bars" | "dots"> & { axisRange: AxisRange }) {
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
      {bars.map((bar) => {
        const startAxisFraction = getAxisFraction(axisRange, bar.startPlainDateTimeMs);
        const lengthAxisFraction = getAxisFraction(axisRange, bar.endPlainDateTimeMs) - startAxisFraction;
        return (
          <span
            key={bar.id}
            className={styles.bar}
            data-kind={bar.kind}
            style={toCSSVars({
              "axis-fraction": formatPercent(startAxisFraction),
              "length-axis-fraction": formatPercent(lengthAxisFraction),
            })}
          />
        );
      })}
      {dots.map((dot) => (
        <span
          key={dot.id}
          className={styles.dot}
          style={toCSSVars({ "axis-fraction": formatPercent(getAxisFraction(axisRange, dot.plainDateTimeMs)) })}
        />
      ))}
    </div>
  );
});
