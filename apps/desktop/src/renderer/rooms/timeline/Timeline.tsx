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
import { TRACK_HEADER_ATTRIBUTE, type TimelineViewport } from "./timelineViewport.ts";
import { ITEM_ID_ATTRIBUTE } from "./TimelineItemButton.tsx";
import { TimelineTrack } from "./TimelineTrack.tsx";
import { findItemIdForKey, isItemMoveKey, type TimelineItem, type Track } from "./tracks.ts";
import styles from "./Timeline.module.css";

/** Properties of `Timeline`. */
export interface TimelineProps {
  tracks: readonly Track[];
  axisRange: AxisRange;
  viewport: TimelineViewport;
  /** Id for the scrolling element, which the frame on the minimap controls. */
  id: string;
}

/** The id of the selected item as the address names it: a file by `source`, a diary entry by `entry`. */
function getSelectedItemId(search: { source?: string; entry?: string }): string | null {
  if (search.entry) return `entry-${search.entry}`;
  return search.source ?? null;
}

/**
 * The time axis itself: a ruler with the times and, below it, one track per device (`TimelineTrack`), on one sheet. The
 * headers of the tracks stay in place at the left under “Gerät und Uhr”, the track lanes scroll sideways; the wheel zooms
 * around the pointer, Shift and the wheel scroll. A click selects an item, which the address then carries; Tab
 * reaches one item, the arrow keys lead from it along the track and to the tracks above and below, Home and End to
 * the first and last of the track.
 */
export function Timeline(props: TimelineProps) {
  const { t } = useLingui();
  const { tracks, axisRange, viewport } = props;
  const scroller = useRef<HTMLDivElement>(null);
  useEffect(() => viewport.attach(scroller.current!), [viewport]);

  const navigate = useNavigate();
  const selectedItemId = getSelectedItemId(useSearch({ strict: false }));
  // Depends on `navigate` only, which the router keeps stable: the compiler keeps the function, and `memo` holds.
  const selectItem = (item: TimelineItem) => {
    const search = item.kind === "diaryEntry" ? { entry: item.diaryEntry.id } : { source: item.id };
    void navigate({ to: ".", search, replace: true });
  };
  const [focusedItemId, setFocusedItemId] = useState<string | null>(null);
  const isOnTracks = (itemId: string | null) =>
    tracks.some((track) => track.timelineItems.some((item) => item.id === itemId));
  const firstItemId = tracks.find((track) => track.timelineItems.length > 0)?.timelineItems[0]?.id ?? null;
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
      className={styles.timeline}
      aria-label={t({
        comment: "Name of the region with the ruler and the tracks of all devices",
        message: "Zeitachse",
      })}
    >
      <div ref={scroller} id={props.id} className={styles.scroller}>
        <Ruler axisRange={axisRange} viewport={viewport} />
        <ul
          className={styles.tracks}
          onKeyDown={onKeyDown}
          onFocus={(event) => setFocusedItemId((event.target as HTMLElement).getAttribute(ITEM_ID_ATTRIBUTE))}
        >
          {tracks.map((track) => {
            const isOnTrack = (itemId: string | null) => track.timelineItems.some((item) => item.id === itemId);
            return (
              <TimelineTrack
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
function Ruler({ axisRange, viewport }: Pick<TimelineProps, "axisRange" | "viewport">) {
  const tickStepDurationMs = useSyncExternalStore(viewport.subscribe, () => viewport.getSnapshot().tickStepDurationMs);
  const tickPlainDateTimeMsList =
    tickStepDurationMs > 0 ? getTickPlainDateTimeMsList(axisRange, tickStepDurationMs) : [];
  return (
    <>
      <div className={styles.ruler}>
        <h2 className={styles.rulerHeader} {...{ [TRACK_HEADER_ATTRIBUTE]: true }}>
          <Trans comment="Heading of the column with the devices in front of the time axis">Gerät und Uhr</Trans>
        </h2>
        <div className={styles.times} aria-hidden="true">
          {tickPlainDateTimeMsList.map((tickPlainDateTimeMs) => (
            <span
              key={tickPlainDateTimeMs}
              className={styles.time}
              style={toCSSVars({ at: formatPercent(getAxisFraction(axisRange, tickPlainDateTimeMs)) })}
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
            style={toCSSVars({ at: formatPercent(getAxisFraction(axisRange, tickPlainDateTimeMs)) })}
          />
        ))}
      </div>
    </>
  );
}
