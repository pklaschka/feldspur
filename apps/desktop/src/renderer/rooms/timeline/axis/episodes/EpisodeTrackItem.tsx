import { Trans, useLingui } from "@lingui/react/macro";
import { toPlainTimeString } from "@feldspur/core/time";
import { toCSSVars } from "../../../../ui/index.ts";
import type { EpisodeEdge } from "../../../../../shared/api/index.ts";
import { clampEdgePlainDateTimeMs } from "../../model/index.ts";
import { type EdgeGripHandlers, type EdgeMoveInput, useEdgeMove } from "./useEdgeMove.ts";
import { formatPercent, getAxisFraction, toHourMinutePlainTimeString } from "../../../../model/index.ts";
import styles from "./EpisodeTrackItem.module.css";

/** Properties of `EpisodeTrackItem`: the episode, the axis it lies on, and what a moved boundary calls. */
export type EpisodeTrackItemProps = EdgeMoveInput;

/**
 * One episode in the episode track: a bar from its start to its end with its number and times, and a grip at each
 * end, which moves that boundary (`useEdgeMove`).
 */
export function EpisodeTrackItem(props: EpisodeTrackItemProps) {
  const { t } = useLingui();
  const { episode, axisRange } = props;
  const { shownEpisode, isMoving, getGripHandlers } = useEdgeMove(props);
  const episodeNumber = episode.index;
  const startPlainTimeString = toHourMinutePlainTimeString(shownEpisode.startPlainDateTimeMs);
  const endPlainTimeString = toHourMinutePlainTimeString(shownEpisode.endPlainDateTimeMs);
  const startAxisFraction = getAxisFraction(axisRange, shownEpisode.startPlainDateTimeMs);
  const lengthAxisFraction = getAxisFraction(axisRange, shownEpisode.endPlainDateTimeMs) - startAxisFraction;
  // A group, so the two grips are read out with the episode they belong to; no element means that.
  return (
    <div
      role="group"
      className={styles.episodeTrackItem}
      data-moving={isMoving || undefined}
      style={toCSSVars({
        "start-axis-fraction": formatPercent(startAxisFraction),
        "length-axis-fraction": formatPercent(lengthAxisFraction),
      })}
      aria-label={t({
        comment:
          "Read out for an episode on the time axis; {episodeNumber}: its number; {startPlainTimeString}, {endPlainTimeString}: times, hh:mm",
        message: `Episode ${episodeNumber}, ${startPlainTimeString} bis ${endPlainTimeString}`,
      })}
    >
      <EdgeGrip
        edge="start"
        minPlainDateTimeMs={clampEdgePlainDateTimeMs(episode, "start", -Infinity, axisRange)}
        maxPlainDateTimeMs={clampEdgePlainDateTimeMs(episode, "start", Infinity, axisRange)}
        plainDateTimeMs={shownEpisode.startPlainDateTimeMs}
        label={t({
          comment:
            "Name of the grip at the start of an episode on the time axis; {episodeNumber}: the episode's number",
          message: `Anfang von Episode ${episodeNumber}`,
        })}
        handlers={getGripHandlers("start")}
      />
      <span className={styles.label} aria-hidden="true">
        <Trans comment="Written on an episode's bar on the time axis; E is short for Episode; {episodeNumber}: its number; {startPlainTimeString}, {endPlainTimeString}: times, hh:mm">
          E{episodeNumber} · <time dateTime={startPlainTimeString}>{startPlainTimeString}</time> –{" "}
          <time dateTime={endPlainTimeString}>{endPlainTimeString}</time>
        </Trans>
      </span>
      <EdgeGrip
        edge="end"
        minPlainDateTimeMs={clampEdgePlainDateTimeMs(episode, "end", -Infinity, axisRange)}
        maxPlainDateTimeMs={clampEdgePlainDateTimeMs(episode, "end", Infinity, axisRange)}
        plainDateTimeMs={shownEpisode.endPlainDateTimeMs}
        label={t({
          comment: "Name of the grip at the end of an episode on the time axis; {episodeNumber}: the episode's number",
          message: `Ende von Episode ${episodeNumber}`,
        })}
        handlers={getGripHandlers("end")}
      />
    </div>
  );
}

/**
 * The grip at one end of an episode: a slider over the time of day, from as early to as late as the boundary may go.
 * A click on it does not reach the axis, so it does not move the playhead.
 */
function EdgeGrip(props: {
  edge: EpisodeEdge;
  /** Earliest and latest point the boundary may go to (`clampEdgePlainDateTimeMs`). */
  minPlainDateTimeMs: number;
  maxPlainDateTimeMs: number;
  plainDateTimeMs: number;
  label: string;
  handlers: EdgeGripHandlers;
}) {
  // A span with the role, not `<input type="range">`: the grip is the thumb alone, at one end of the bar it moves,
  // and the input would draw a track of its own across the axis.
  return (
    // eslint-disable-next-line jsx-a11y/click-events-have-key-events -- the click is only kept from seeking on the axis; the keys come with `handlers` (onKeyDown)
    <span
      role="slider"
      tabIndex={0}
      className={styles.grip}
      data-edge={props.edge}
      aria-label={props.label}
      aria-orientation="horizontal"
      aria-valuemin={props.minPlainDateTimeMs}
      aria-valuemax={props.maxPlainDateTimeMs}
      aria-valuenow={props.plainDateTimeMs}
      aria-valuetext={toPlainTimeString(props.plainDateTimeMs)}
      onClick={(event) => event.stopPropagation()}
      {...props.handlers}
    />
  );
}
