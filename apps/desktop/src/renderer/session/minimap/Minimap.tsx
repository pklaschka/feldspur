import { formatPlainDateTimeMs, toMilliseconds } from "@feldspur/core/time";
import { useLingui } from "@lingui/react/macro";
import { memo, type PointerEvent, type ReactNode } from "react";
import type { EpisodeView } from "../../../shared/api/index.ts";
import { getSharedTooltipProps, Icon, toCSSVars } from "../../ui/index.ts";
import {
  type AxisRange,
  formatPercent,
  getAxisFraction,
  getAxisRangeAround,
  getOverviewTickStepDurationMs,
  getTickPlainDateTimeMsList,
  type MinimapBar,
  type MinimapDot,
  type MinimapSeekDirection,
  toHourMinutePlainTimeString,
} from "../../model/index.ts";
import { formatDateOfMoment, formatMoment } from "../moment.ts";
import { Playhead } from "../Playhead.tsx";
import { SeekableMinimapLine } from "./SeekableMinimapLine.tsx";
import styles from "./Minimap.module.css";

/**
 * Properties of `Minimap`: either a click on the minimap sets the time, or what is on top of the minimap handles the
 * pointer.
 */
export type MinimapProps = MinimapContentProps &
  (
    | {
        /**
         * Receives the time that a click or a key on the minimap asks for; possibly one where nothing was recorded. A
         * key that steps from the minimap's current time (the arrows, Page Up and Page Down) also says which way it
         * stepped.
         */
        onSeek: (plainDateTimeMs: number, direction?: MinimapSeekDirection) => void;
        children?: undefined;
        onLinePointerDown?: undefined;
      }
    | {
        onSeek?: undefined;
        /**
         * What is on top of the marks, such as the frame around the part the time axis shows; placed in axis fractions.
         */
        children: ReactNode;
        /** A press anywhere on the line, on `children` too. */
        onLinePointerDown: (event: PointerEvent<HTMLDivElement>) => void;
      }
  );

/** Properties of `Minimap` in every use. */
interface MinimapContentProps {
  /** From when to when the session's content reaches (`getContentRange`): the times in front of the minimap. */
  contentRange: AxisRange;
  /** One bar per recording (`getMinimapMarks`). */
  bars: readonly MinimapBar[];
  /** One dot per thing at a single moment, such as a photo (`getMinimapMarks`). */
  dots: readonly MinimapDot[];
  /**
   * The session's episodes, each drawn as a stroke along the lower edge of the minimap, as in the design; `null` for a
   * session that forms none.
   */
  episodes: readonly MinimapEpisode[] | null;
  /**
   * Where the playhead is, `null` for nowhere. Left out, the playhead follows the shared playback by itself, without a
   * React re-render at every step; use this while something can play.
   */
  positionPlainDateTimeMs?: number | null;
}

/** What the minimap needs of an episode: its number as the key, and from when to when it reaches. */
type MinimapEpisode = Pick<EpisodeView, "index" | "startPlainDateTimeMs" | "endPlainDateTimeMs">;

/** A minimap without episodes; the same list for every render, so the marks do not re-render. */
const NO_EPISODES: readonly MinimapEpisode[] = [];

/** Midnight is a multiple of this in `PlainDateTimeMs`; the tick there names the day that begins. */
const DAY_DURATION_MS = toMilliseconds({ days: 1 });

/**
 * The minimap shows the whole session in one narrow line: a thin bar per recording and a diamond per photo, a stroke
 * along the lower edge per episode, the hours as ticks, the playhead and, in front, from when to when the session
 * reaches (with the days, if it goes past midnight). It spans the same stretch of time as the time axis
 * (`getAxisRange`). With `onSeek` the minimap is a slider: a click or the arrow keys set the time. Without it,
 * `children` are on top of the marks and the caller handles the pointer, as the frame on the minimap of the room
 * “Zeitachse”.
 */
export function Minimap(props: MinimapProps) {
  const { i18n, t } = useLingui();
  const { contentRange, bars, dots, positionPlainDateTimeMs, onSeek } = props;
  const axisRange = getAxisRangeAround(contentRange);
  const startMoment = formatMoment(contentRange.startPlainDateTimeMs, contentRange, i18n.locale);
  const endMoment = formatMoment(contentRange.endPlainDateTimeMs, contentRange, i18n.locale);
  const marksAndPlayhead = (
    <>
      <MinimapMarks
        bars={bars}
        dots={dots}
        episodes={props.episodes ?? NO_EPISODES}
        axisRange={axisRange}
        contentRange={contentRange}
      />
      <Playhead axisRange={axisRange} positionPlainDateTimeMs={positionPlainDateTimeMs} />
    </>
  );
  const seekTooltip = t({
    comment: "Tooltip of the times in front of the minimap, which shows the whole session in one line",
    message: "Der ganze Einsatz. Ein Klick springt an die Uhrzeit.",
  });
  return (
    <div className={styles.minimap}>
      <p className={styles.sessionTimes} {...getSharedTooltipProps(onSeek && seekTooltip)}>
        <Icon name="clock" />
        <span data-visually-hidden>
          {t({
            comment:
              "Read out for the times in front of the minimap; {startMoment}, {endMoment}: times like 10:15, with the day in front (14.09. 10:15) if the session lies on several days",
            message: `Der Einsatz reicht von ${startMoment} bis ${endMoment}`,
          })}
        </span>
        <span aria-hidden="true">
          <time dateTime={formatPlainDateTimeMs(contentRange.startPlainDateTimeMs)}>{startMoment}</time>
          {"\u00a0– "}
          <time dateTime={formatPlainDateTimeMs(contentRange.endPlainDateTimeMs)}>{endMoment}</time>
        </span>
      </p>
      {onSeek ? (
        <SeekableMinimapLine
          className={styles.line}
          axisRange={axisRange}
          contentRange={contentRange}
          positionPlainDateTimeMs={positionPlainDateTimeMs}
          onSeek={onSeek}
        >
          {marksAndPlayhead}
        </SeekableMinimapLine>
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
 * What the minimap draws of the session: the hours, one mark per file and one stroke per episode. Kept apart and in
 * `memo`, so that none of it re-renders while the playhead or what is on top of the minimap moves.
 */
const MinimapMarks = memo(function MinimapMarks({
  bars,
  dots,
  episodes,
  axisRange,
  contentRange,
}: Pick<MinimapContentProps, "bars" | "dots" | "contentRange"> & {
  episodes: readonly MinimapEpisode[];
  axisRange: AxisRange;
}) {
  return (
    <div className={styles.marks} aria-hidden="true">
      <MinimapTicks axisRange={axisRange} contentRange={contentRange} />
      {episodes.map((episode) => {
        const startAxisFraction = getAxisFraction(axisRange, episode.startPlainDateTimeMs);
        const lengthAxisFraction = getAxisFraction(axisRange, episode.endPlainDateTimeMs) - startAxisFraction;
        return (
          <span
            key={episode.index}
            className={styles.episode}
            style={toCSSVars({
              "axis-fraction": formatPercent(startAxisFraction),
              "length-axis-fraction": formatPercent(lengthAxisFraction),
            })}
          />
        );
      })}
      {bars.map((bar) => {
        const startAxisFraction = getAxisFraction(axisRange, bar.startPlainDateTimeMs);
        const lengthAxisFraction = getAxisFraction(axisRange, bar.endPlainDateTimeMs) - startAxisFraction;
        return (
          <span
            key={bar.id}
            className={styles.bar}
            data-kind={bar.sourceKind}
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

/** The hours along the minimap; at midnight the day that begins, with its year only if the content spans several. */
function MinimapTicks({ axisRange, contentRange }: { axisRange: AxisRange; contentRange: AxisRange }) {
  const { i18n } = useLingui();
  return getTickPlainDateTimeMsList(axisRange, getOverviewTickStepDurationMs(axisRange)).map((tickPlainDateTimeMs) => (
    <time
      key={tickPlainDateTimeMs}
      className={styles.tick}
      dateTime={formatPlainDateTimeMs(tickPlainDateTimeMs)}
      style={toCSSVars({ "axis-fraction": formatPercent(getAxisFraction(axisRange, tickPlainDateTimeMs)) })}
    >
      {tickPlainDateTimeMs % DAY_DURATION_MS === 0 && !axisRange.isDateUnknown
        ? formatDateOfMoment(tickPlainDateTimeMs, contentRange, i18n.locale)
        : toHourMinutePlainTimeString(tickPlainDateTimeMs)}
    </time>
  ));
}
