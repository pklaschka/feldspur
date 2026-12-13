import { Trans, useLingui } from "@lingui/react/macro";
import { useNavigate, useSearch } from "@tanstack/react-router";
import { useEffect, useRef, useState, useSyncExternalStore, type KeyboardEvent } from "react";
import { toCSSVars } from "../../ui/index.ts";
import {
  getAxisFraction,
  getTickPlainDateTimeMsList,
  toHourMinutePlainTimeString,
  formatPercent,
  type AxisRange,
} from "./axis.ts";
import { AXIS_HEADER_ATTRIBUTE, type AxisView } from "./axisView.ts";
import { ITEM_ID_ATTRIBUTE } from "./LaneItemButton.tsx";
import { TrackRow } from "./TrackRow.tsx";
import { findItemIdForKey, isItemMoveKey, type LaneItem, type Track } from "./tracks.ts";
import styles from "./TrackList.module.css";

/** Properties of `TrackList`. */
export interface TrackListProps {
  tracks: readonly Track[];
  range: AxisRange;
  axisView: AxisView;
  /** Id for the scrolling element, which the frame on the day strip controls. */
  id: string;
}

/** The id of the selected item as the address names it: a file by `source`, a diary entry by `entry`. */
function getSelectedItemId(search: { source?: string; entry?: string }): string | null {
  if (search.entry) return `entry-${search.entry}`;
  return search.source ?? null;
}

/**
 * The time axis itself: a ruler with the times and, below it, one track per device (`TrackRow`), on one sheet. The
 * headers of the tracks stay in place at the left under “Gerät und Uhr”, the lanes scroll sideways; the wheel zooms
 * around the pointer, Shift and the wheel scroll. A click selects an item, which the address then carries; Tab
 * reaches one item, the arrow keys lead from it along the track and to the tracks above and below, Home and End to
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
  const [focusedItemId, setFocusedItemId] = useState<string | null>(null);
  const isOnTracks = (itemId: string | null) =>
    tracks.some((track) => track.laneItems.some((item) => item.id === itemId));
  const firstItemId = tracks.find((track) => track.laneItems.length > 0)?.laneItems[0]?.id ?? null;
  const tabStopItemId = [focusedItemId, selectedItemId].find(isOnTracks) ?? firstItemId;

  const onKeyDown = (event: KeyboardEvent<HTMLUListElement>) => {
    const fromItemId = (event.target as HTMLElement).getAttribute(ITEM_ID_ATTRIBUTE);
    const targetItemId = fromItemId && isItemMoveKey(event.key) && findItemIdForKey(tracks, fromItemId, event.key);
    if (!targetItemId) return;
    event.preventDefault();
    const selector = `[${ITEM_ID_ATTRIBUTE}="${CSS.escape(targetItemId)}"]`;
    event.currentTarget.querySelector<HTMLElement>(selector)?.focus();
  };
  return (
    <section
      className={styles.trackList}
      aria-label={t({
        comment: "Name of the region with the ruler and the tracks of all devices",
        message: "Zeitachse",
      })}
    >
      <div ref={scroller} id={props.id} className={styles.scroller}>
        <Ruler range={range} axisView={axisView} />
        <ul
          className={styles.tracks}
          onKeyDown={onKeyDown}
          onFocus={(event) => setFocusedItemId((event.target as HTMLElement).getAttribute(ITEM_ID_ATTRIBUTE))}
        >
          {tracks.map((track) => {
            const isOnTrack = (itemId: string | null) => track.laneItems.some((item) => item.id === itemId);
            return (
              <TrackRow
                key={track.device?.id ?? "withoutDevice"}
                track={track}
                selectedItemId={isOnTrack(selectedItemId) ? selectedItemId : null}
                tabStopItemId={isOnTrack(tabStopItemId) ? tabStopItemId : null}
                onSelect={selectItem}
              />
            );
          })}
        </ul>
      </div>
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
