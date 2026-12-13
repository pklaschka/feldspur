/**
 * The sign of a kind of material in the field calendar: in a session's track (`CalendarRow`) at its place on the axis,
 * and in the legend (`FieldCalendar`) beside the kind's name.
 */
import type { CalendarKind } from "@feldspur/media/field-calendar";
import { toCSSVars } from "../ui/index.ts";
import styles from "./CalendarMarkSign.module.css";

/** A share of the axis as the stylesheet reads it (`12.5%`); nothing stays nothing. */
const formatPercent = (share: number | undefined) => (share === undefined ? undefined : `${share}%`);

/**
 * The sign of a kind: a bar for audio and video, a diamond for photos, a stroke for the diary. The shape tells the
 * kinds apart, the colour only supports it. In the track the stylesheet places the sign: in the lane of its kind, at
 * the share of the axis that `from` and `to` name (`--from`, `--to` in `CalendarMarkSign.module.css`).
 *
 * @param props.legend In the legend the sign stands in the text line, with a fixed width for the bar, instead of at a
 *   place in the track.
 * @param props.from Where the sign starts, as a percentage of the axis. Left out in the legend.
 * @param props.to Where a bar ends, as a percentage of the axis. Left out for a point in time (photo, diary entry).
 */
export function CalendarMarkSign(props: { kind: CalendarKind; legend?: boolean; from?: number; to?: number }) {
  const { kind } = props;
  return (
    <span
      aria-hidden="true"
      className={styles.calendarMarkSign}
      data-kind={kind}
      data-legend={props.legend || undefined}
      style={toCSSVars({ from: formatPercent(props.from), to: formatPercent(props.to) })}
    />
  );
}
