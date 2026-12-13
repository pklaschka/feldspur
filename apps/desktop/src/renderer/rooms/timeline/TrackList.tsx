import { Trans, useLingui } from "@lingui/react/macro";
import { useNavigate, useSearch } from "@tanstack/react-router";
import { useEffect, useId, useRef, useSyncExternalStore, type MouseEvent } from "react";
import type { SessionView } from "../../../shared/api.ts";
import { playback } from "../../platform/index.ts";
import { toCSSVars } from "../../ui/index.ts";
import {
  getPlainDateTimeMsAtAxisFraction,
  getAxisFraction,
  getTickPlainDateTimeMsList,
  toHourMinutePlainTimeString,
  formatPercent,
  type AxisRange,
} from "./axis.ts";
import { AXIS_HEADER_ATTRIBUTE, type AxisView } from "./axisView.ts";
import type { Envelope } from "./envelope.ts";
import { EpisodeRow } from "./EpisodeRow.tsx";
import { ItemHoverCard } from "./ItemHoverCard.tsx";
import { getOpenTarget } from "./open.ts";
import { Playhead } from "./Playhead.tsx";
import { TrackRow } from "./TrackRow.tsx";
import type { LaneItem, Track } from "./tracks.ts";
import { useItemFocus } from "./useItemFocus.ts";
import styles from "./TrackList.module.css";

/** Properties of `TrackList`. */
export interface TrackListProps {
  tracks: readonly Track[];
  range: AxisRange;
  axisView: AxisView;
  /** Id for the scrolling element, which the frame on the day strip controls. */
  id: string;
  /** The session on the axis: its id for the addresses, its episodes for their row. */
  view: SessionView;
  /** The envelopes of the session's analysed sound tracks, by the id of their source. */
  envelopes: Readonly<Record<string, Envelope>>;
}

/** The id of the selected item as the address names it: a file by `source`, a diary entry by `entry`. */
function getSelectedItemId(search: { source?: string; entry?: string }): string | null {
  if (search.entry) return `entry-${search.entry}`;
  return search.source ?? null;
}

/**
 * The time axis itself: a ruler with the times and, below it, the episodes row of a session that forms episodes
 * (`EpisodeRow`) and one track per device (`TrackRow`), on one sheet. The
 * headers of the tracks stay in place at the left under “Gerät und Uhr”, the lanes scroll sideways; the wheel zooms
 * around the pointer, Shift and the wheel scroll. A click puts the playhead where it lands and, on an item, selects
 * it, which the address then carries; a double click opens it where one goes on working with it, and a card at the
 * item under the pointer says more about it. Tab reaches one item, the arrow keys lead from it along the track and to the tracks above and below, Home and End to
 * the first and last of the track.
 */
export function TrackList(props: TrackListProps) {
  const { t } = useLingui();
  const { tracks, range, axisView } = props;
  const scroller = useRef<HTMLDivElement>(null);
  useEffect(() => axisView.attach(scroller.current!), [axisView]);

  const navigate = useNavigate();
  const selectedItemId = getSelectedItemId(useSearch({ strict: false }));
  // Depends on `navigate` only, which the router keeps stable: the compiler keeps the function, and `memo` holds.
  const selectItem = (item: LaneItem) => {
    const search = item.kind === "diaryEntry" ? { entry: item.entry.id } : { source: item.id };
    void navigate({ to: ".", search, replace: true });
  };
  // Depends on the session and `navigate` only, so it stays stable as well.
  const openItem = (item: LaneItem) => {
    const { room, search } = getOpenTarget(item, playback.get().positionPlainDateTimeMs);
    void navigate({ to: "/session/$sessionId/$room", params: { sessionId: props.view.session.id, room }, search });
  };
  const trackElements = useRef<HTMLUListElement>(null);
  const hoverCardId = useId();
  // A click anywhere on the axis puts the playhead there, on an item too (which it selects as well).
  const seekToPointer = (event: MouseEvent<HTMLDivElement>) => {
    // Not from a header: its menu lies over the lanes when open, and choosing from it is no click on the axis.
    if ((event.target as Element).closest(`[${AXIS_HEADER_ATTRIBUTE}]`)) return;
    const axisFraction = axisView.getAxisFractionAtClientX(event.clientX);
    if (axisFraction !== null) playback.seek(getPlainDateTimeMsAtAxisFraction(range, axisFraction));
  };
  const itemFocus = useItemFocus(tracks, selectedItemId);
  return (
    <section
      className={styles.trackList}
      aria-label={t({
        comment: "Name of the region with the ruler and the tracks of all devices",
        message: "Zeitachse",
      })}
    >
      <div ref={scroller} id={props.id} className={styles.scroller} onClick={seekToPointer}>
        <Ruler range={range} axisView={axisView} />
        {props.view.session.episodes && <EpisodeRow view={props.view} range={range} axisView={axisView} />}
        <ul ref={trackElements} className={styles.tracks} onKeyDown={itemFocus.onKeyDown} onFocus={itemFocus.onFocus}>
          {tracks.map((track) => {
            const isOnTrack = (itemId: string | null) => track.laneItems.some((item) => item.id === itemId);
            return (
              <TrackRow
                key={track.device?.id ?? "withoutDevice"}
                track={track}
                selectedItemId={isOnTrack(selectedItemId) ? selectedItemId : null}
                tabStopItemId={isOnTrack(itemFocus.tabStopItemId) ? itemFocus.tabStopItemId : null}
                onSelect={selectItem}
                onOpen={openItem}
                envelopes={props.envelopes}
                hoverCardId={hoverCardId}
              />
            );
          })}
        </ul>
        <div className={styles.playheadLayer}>
          <Playhead range={range} />
        </div>
      </div>
      {/* Outside the scrolling element: a click on the card, which stays open under the pointer, must not seek. */}
      <ItemHoverCard id={hoverCardId} tracks={tracks} container={trackElements} />
    </section>
  );
}

/**
 * The ruler above the tracks: the heading of the headers' column, the times, and the lines of the times down over
 * all tracks. Of the zoom, React hears only the step between two times; the rest is one CSS variable on the scrolling
 * element.
 */
function Ruler({ range, axisView }: Pick<TrackListProps, "range" | "axisView">) {
  const tickStepDurationMs = useSyncExternalStore(axisView.subscribe, () => axisView.getSnapshot().tickStepDurationMs);
  const tickPlainDateTimeMsList = tickStepDurationMs > 0 ? getTickPlainDateTimeMsList(range, tickStepDurationMs) : [];
  return (
    <>
      <div className={styles.ruler}>
        <h2 className={styles.rulerHeader} {...{ [AXIS_HEADER_ATTRIBUTE]: true }}>
          <Trans comment="Heading of the column with the devices in front of the time axis">Gerät und Uhr</Trans>
        </h2>
        <div className={styles.times} aria-hidden="true">
          {tickPlainDateTimeMsList.map((tickPlainDateTimeMs) => (
            <span
              key={tickPlainDateTimeMs}
              className={styles.time}
              style={toCSSVars({ at: formatPercent(getAxisFraction(range, tickPlainDateTimeMs)) })}
            >
              {toHourMinutePlainTimeString(tickPlainDateTimeMs)}
            </span>
          ))}
        </div>
      </div>
      <div className={styles.gridLines} aria-hidden="true">
        {tickPlainDateTimeMsList.map((tickPlainDateTimeMs) => (
          <span
            key={tickPlainDateTimeMs}
            className={styles.gridLine}
            style={toCSSVars({ at: formatPercent(getAxisFraction(range, tickPlainDateTimeMs)) })}
          />
        ))}
      </div>
    </>
  );
}
