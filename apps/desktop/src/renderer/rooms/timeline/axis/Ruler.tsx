/**
 * The ruler of the time axis (`Timeline.tsx`): the head of the headers' column, the times above the tracks, and their
 * lines down over all tracks.
 */
import { formatPlainDateTimeMs, toPlainDateString, type PlainDateTimeMs } from "@feldspur/core/time";
import { Trans, useLingui } from "@lingui/react/macro";
import { useSyncExternalStore } from "react";
import { formatDate } from "../../../i18n/index.ts";
import { isAcrossDays } from "../../../session/index.ts";
import { toCSSVars } from "../../../ui/index.ts";
import { formatRulerTick, type TickStep } from "./ruler.ts";
import { TRACK_HEADER_ATTRIBUTE, type TimelineViewport } from "./timelineViewport.ts";
import { useDrawnTicks } from "./useDrawnTicks.ts";
import {
  type AxisRange,
  formatPercent,
  getAxisFraction,
  getPlainDateTimeMsAtAxisFraction,
  toHourMinutePlainTimeString,
} from "../../../model/index.ts";
import styles from "./Ruler.module.css";

/** Properties of `Ruler`. */
export interface RulerProps extends ViewportProps {
  /** `"diary"` while the task “Tagebuch” is open: the head then names the stretch of time in sight (`TimelineProps`). */
  focus?: "diary";
}

/** What the parts of the ruler need that say what is in sight. */
interface ViewportProps {
  axisRange: AxisRange;
  viewport: TimelineViewport;
}

/**
 * The ruler above the tracks: the heading of the headers' column, the times or days (`formatRulerTick`), and their
 * lines down over all tracks. Only the ticks in sight and some beside them are drawn (`useDrawnTicks`).
 */
export function Ruler({ axisRange, viewport, focus }: RulerProps) {
  const { ticks, tickStep } = useDrawnTicks(axisRange, viewport);
  return (
    <>
      <div className={styles.ruler}>
        <RulerHeader axisRange={axisRange} viewport={viewport} focus={focus} />
        <RulerTimes axisRange={axisRange} ticks={ticks} tickStep={tickStep} />
      </div>
      <GridLines axisRange={axisRange} ticks={ticks} />
    </>
  );
}

/**
 * The head of the headers' column: “Gerät und Uhr”, and on an axis over several days from which day on one sees the
 * tracks, so the day is there where the ruler has times only. While the task “Tagebuch” is open, the stretch of time in
 * sight instead.
 */
function RulerHeader({ axisRange, viewport, focus }: RulerProps) {
  const isDiaryOpen = focus === "diary";
  const isFirstDateShown = !isDiaryOpen && isAcrossDays(axisRange);
  return (
    <div className={styles.header} {...{ [TRACK_HEADER_ATTRIBUTE]: true }}>
      <h2 className={styles.heading}>
        {isDiaryOpen ? (
          <VisibleRange axisRange={axisRange} viewport={viewport} />
        ) : (
          <Trans comment="Heading of the column with the devices in front of the time axis">Gerät und Uhr</Trans>
        )}
      </h2>
      {isFirstDateShown && <FirstDateInSight axisRange={axisRange} viewport={viewport} />}
    </div>
  );
}

/** The times or days of the ticks, each beside its line; none until the viewport is measured (`tickStep`). */
function RulerTimes(props: { axisRange: AxisRange; ticks: readonly PlainDateTimeMs[]; tickStep: TickStep | null }) {
  const { i18n } = useLingui();
  const { axisRange, ticks, tickStep } = props;
  return (
    <div className={styles.times} aria-hidden="true">
      {tickStep &&
        ticks.map((tickPlainDateTimeMs) => (
          <time
            key={tickPlainDateTimeMs}
            className={styles.time}
            dateTime={formatPlainDateTimeMs(tickPlainDateTimeMs)}
            style={getTickPlaceCSSVars(axisRange, tickPlainDateTimeMs)}
          >
            {formatRulerTick(tickPlainDateTimeMs, tickStep, axisRange, i18n.locale)}
          </time>
        ))}
    </div>
  );
}

/** The lines of the ticks, down over all tracks. */
function GridLines({ axisRange, ticks }: { axisRange: AxisRange; ticks: readonly PlainDateTimeMs[] }) {
  return (
    <div className={styles.gridLines} aria-hidden="true">
      {ticks.map((tickPlainDateTimeMs) => (
        <span
          key={tickPlainDateTimeMs}
          className={styles.gridLine}
          style={getTickPlaceCSSVars(axisRange, tickPlainDateTimeMs)}
        />
      ))}
    </div>
  );
}

/** The day at the left edge of what one sees, “ab 14.09.2026”, right in front of the ruler. */
function FirstDateInSight({ axisRange, viewport }: ViewportProps) {
  const { i18n } = useLingui();
  const startPlainDateString = useFirstPlainDateInSight(axisRange, viewport);
  const firstDateText = formatDate(startPlainDateString, i18n.locale);
  return (
    <p className={styles.firstDateInSight}>
      <Trans comment="In front of the ruler of the time axis, if the axis spans several days: the day at the left edge of what is in sight; {firstDateText}: a date like 14.09.2026">
        ab <time dateTime={startPlainDateString}>{firstDateText}</time>
      </Trans>
    </p>
  );
}

/**
 * The stretch of time in sight, “10:00 – 11:00”, in the ruler's head while the task “Tagebuch” is open. On an axis over
 * several days with the day in front (“14.09.2026, 10:00 – 11:00”), and where several days are in sight, only the days.
 */
function VisibleRange({ axisRange, viewport }: ViewportProps) {
  const { i18n } = useLingui();
  const { startPlainDateString, startPlainTimeString, endPlainDateString, endPlainTimeString } = useVisibleRange(
    axisRange,
    viewport,
  );
  const isAxisAcrossDays = isAcrossDays(axisRange);
  const areSeveralDaysInSight = isAxisAcrossDays && startPlainDateString !== endPlainDateString;
  const firstDate = <time dateTime={startPlainDateString}>{formatDate(startPlainDateString, i18n.locale)}</time>;
  const lastDate = <time dateTime={endPlainDateString}>{formatDate(endPlainDateString, i18n.locale)}</time>;
  const plainTimes = (
    <Trans comment="Head of the ruler while the task “Tagebuch” is open: the stretch of time in sight on the axis, as “10:00 – 11:00”">
      <time dateTime={startPlainTimeString}>{startPlainTimeString}</time> –{" "}
      <time dateTime={endPlainTimeString}>{endPlainTimeString}</time>
    </Trans>
  );
  if (areSeveralDaysInSight)
    return (
      // plain: one element, so that the days and the dash stay one line of text in the flex row of the ruler's head
      <span className={styles.timesInSight}>
        {firstDate} – {lastDate}
      </span>
    );
  if (isAxisAcrossDays)
    return (
      // plain: one element, so that day and times stay one line of text in the flex row of the ruler's head
      <span className={styles.timesInSight}>
        {firstDate}, {plainTimes}
      </span>
    );
  // plain: one element, so that the times and the dash stay one line of text in the flex row of the ruler's head
  return <span className={styles.timesInSight}>{plainTimes}</span>;
}

/**
 * From when to when the tracks are in sight, by day and time. It follows zooming and scrolling; React draws anew only
 * when one of the texts changes.
 */
function useVisibleRange(axisRange: AxisRange, viewport: TimelineViewport) {
  const getStart = () => getPlainDateTimeMsAtAxisFraction(axisRange, viewport.getViewState().viewportStartAxisFraction);
  const getEnd = () => {
    const { viewportStartAxisFraction, viewportLengthAxisFraction } = viewport.getViewState();
    return getPlainDateTimeMsAtAxisFraction(axisRange, viewportStartAxisFraction + viewportLengthAxisFraction);
  };
  return {
    startPlainDateString: useFirstPlainDateInSight(axisRange, viewport),
    startPlainTimeString: useSyncExternalStore(viewport.subscribe, () => toHourMinutePlainTimeString(getStart())),
    endPlainDateString: useSyncExternalStore(viewport.subscribe, () => toPlainDateString(getEnd())),
    endPlainTimeString: useSyncExternalStore(viewport.subscribe, () => toHourMinutePlainTimeString(getEnd())),
  };
}

/** The day at the left edge of what is in sight; React draws anew only when the day changes. */
function useFirstPlainDateInSight(axisRange: AxisRange, viewport: TimelineViewport): string {
  return useSyncExternalStore(viewport.subscribe, () =>
    toPlainDateString(getPlainDateTimeMsAtAxisFraction(axisRange, viewport.getViewState().viewportStartAxisFraction)),
  );
}

/** Where a tick stands on the axis, for the stylesheet. */
function getTickPlaceCSSVars(axisRange: AxisRange, tickPlainDateTimeMs: PlainDateTimeMs) {
  return toCSSVars({ "axis-fraction": formatPercent(getAxisFraction(axisRange, tickPlainDateTimeMs)) });
}
