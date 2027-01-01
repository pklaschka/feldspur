/**
 * The sign of a kind of material in the field calendar: in a session's track (`CalendarRow`) at its place on the axis,
 * and in the legend (`FieldCalendar`) beside the kind's name.
 */
import type { CalendarMarkKind } from "@feldspur/media/field-calendar";
import { toCSSVars } from "../../../ui/index.ts";
import styles from "./CalendarMarkSign.module.css";

/**
 * The sign of a kind: a bar for audio and video, a diamond for photos, a stroke for the diary. The shape tells the
 * kinds apart, the color only supports it. In the track the stylesheet places the sign: in the lane of its kind, at
 * the percentages of the axis that `startAxisPercent` and `endAxisPercent` name (`--start-axis-percent`,
 * `--end-axis-percent` in `CalendarMarkSign.module.css`).
 *
 * @param props.isInLegend In the legend the sign stands in the text line, with a fixed width for the bar, instead of at
 *   a place in the track.
 * @param props.startAxisPercent Where the sign starts, as a percentage of the axis. Left out in the legend.
 * @param props.endAxisPercent Where a bar ends, as a percentage of the axis. Left out for a point in time (photo, diary
 *   entry).
 */
export function CalendarMarkSign(props: {
  calendarMarkKind: CalendarMarkKind;
  isInLegend?: boolean;
  startAxisPercent?: number;
  endAxisPercent?: number;
}) {
  const { calendarMarkKind } = props;
  return (
    <span
      aria-hidden="true"
      className={styles.calendarMarkSign}
      data-kind={calendarMarkKind}
      data-in-legend={props.isInLegend || undefined}
      style={toCSSVars({
        "start-axis-percent": formatAxisPercent(props.startAxisPercent),
        "end-axis-percent": formatAxisPercent(props.endAxisPercent),
      })}
    />
  );
}

/** A percentage of the axis as the stylesheet reads it (`12.5%`); nothing stays nothing. */
function formatAxisPercent(axisPercent: number | undefined) {
  return axisPercent === undefined ? undefined : `${axisPercent}%`;
}
