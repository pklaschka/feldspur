import { useLingui } from "@lingui/react/macro";
import { toPlainTimeString } from "@feldspur/core/time";
import { toCSSVars } from "../../ui/index.ts";
import { getShare, toHourMinutePlainTimeString, toPercent, type AxisRange } from "./axis.ts";
import type { EpisodeEdge } from "./episodes.ts";
import { useEdgeMove, type EdgeGripHandlers, type EdgeMoveInput } from "./useEdgeMove.ts";
import styles from "./EpisodeBar.module.css";

/** Properties of `EpisodeBar`: the episode, the axis it lies on, and what a moved boundary calls. */
export type EpisodeBarProps = EdgeMoveInput;

/**
 * One episode in the episodes row: a bar from its start to its end with its number and times, and a grip at each
 * end, which moves that boundary (`useEdgeMove`).
 */
export function EpisodeBar(props: EpisodeBarProps) {
  const { t } = useLingui();
  const { episode, range } = props;
  const { shownEpisode: shown, isMoving, getGripProps } = useEdgeMove(props);
  const { index } = episode;
  const startPlainTimeString = toHourMinutePlainTimeString(shown.startPlainDateTimeMs);
  const endPlainTimeString = toHourMinutePlainTimeString(shown.endPlainDateTimeMs);
  const startShare = getShare(range, shown.startPlainDateTimeMs);
  const lengthShare = getShare(range, shown.endPlainDateTimeMs) - startShare;
  return (
    <div
      role="group"
      className={styles.episodeBar}
      data-moving={isMoving || undefined}
      style={toCSSVars({ start: toPercent(startShare), length: toPercent(lengthShare) })}
      aria-label={t({
        comment:
          "Read out for an episode on the time axis; {index}: its number; {startPlainTimeString}, {endPlainTimeString}: times, hh:mm",
        message: `Episode ${index}, ${startPlainTimeString} bis ${endPlainTimeString}`,
      })}
    >
      <EdgeGrip
        edge="start"
        range={range}
        plainDateTimeMs={shown.startPlainDateTimeMs}
        label={t({
          comment: "Name of the grip at the start of an episode on the time axis; {index}: the episode's number",
          message: `Anfang von Episode ${index}`,
        })}
        handlers={getGripProps("start")}
      />
      <span className={styles.label} aria-hidden="true">
        {t({
          comment:
            "Written on an episode's bar on the time axis; E is short for Episode; {index}: its number; {startPlainTimeString}, {endPlainTimeString}: times, hh:mm",
          message: `E${index} · ${startPlainTimeString} – ${endPlainTimeString}`,
        })}
      </span>
      <EdgeGrip
        edge="end"
        range={range}
        plainDateTimeMs={shown.endPlainDateTimeMs}
        label={t({
          comment: "Name of the grip at the end of an episode on the time axis; {index}: the episode's number",
          message: `Ende von Episode ${index}`,
        })}
        handlers={getGripProps("end")}
      />
    </div>
  );
}

/**
 * The grip at one end of an episode: a slider over the time of day. A click on it does not reach the axis, so it does
 * not move the playhead.
 */
function EdgeGrip(props: {
  edge: EpisodeEdge;
  range: AxisRange;
  plainDateTimeMs: number;
  label: string;
  handlers: EdgeGripHandlers;
}) {
  return (
    <span
      role="slider"
      tabIndex={0}
      className={styles.grip}
      data-edge={props.edge}
      aria-label={props.label}
      aria-orientation="horizontal"
      aria-valuemin={props.range.startPlainDateTimeMs}
      aria-valuemax={props.range.endPlainDateTimeMs}
      aria-valuenow={props.plainDateTimeMs}
      aria-valuetext={toPlainTimeString(props.plainDateTimeMs)}
      onClick={(event) => event.stopPropagation()}
      {...props.handlers}
    />
  );
}
