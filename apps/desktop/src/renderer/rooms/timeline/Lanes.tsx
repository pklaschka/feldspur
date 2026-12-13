import { Trans, useLingui } from "@lingui/react/macro";
import { toPlainTimeString } from "@feldspur/core/time";
import { useNavigate, useSearch } from "@tanstack/react-router";
import { useEffect, useRef, useState, useSyncExternalStore, type KeyboardEvent } from "react";
import type { SessionView } from "../../../shared/api.ts";
import { toCSSVars } from "../../ui/index.ts";
import { getShare, getTickPlainDateTimeMsList, toPercent, type AxisRange } from "./axis.ts";
import { AXIS_HEAD_ATTRIBUTE, type AxisView } from "./axisView.ts";
import { ITEM_ID_ATTRIBUTE } from "./LaneItem.tsx";
import { TrackRow } from "./TrackRow.tsx";
import { findItemIdForKey, type LaneItem, type Track } from "./tracks.ts";
import styles from "./Lanes.module.css";

/** Properties of `Lanes`. */
export interface LanesProps {
  view: SessionView;
  tracks: readonly Track[];
  range: AxisRange;
  axisView: AxisView;
  /** Id for the scrolling element, which the frame on the day strip controls. */
  id: string;
}

/** The id of the selected item as the address names it: a file by `source`, a diary entry by `entry`. */
function getSelectedId(search: { source?: string; entry?: string }): string | null {
  if (search.entry) return `entry-${search.entry}`;
  return search.source ?? null;
}

/**
 * The time axis itself: a ruler with the times and, below it, one track per device (`TrackRow`), on one sheet. The
 * heads of the tracks stay in place at the left under “Gerät und Uhr”, the lanes scroll sideways; the wheel zooms
 * around the pointer, Shift and the wheel scroll. A click selects an item, which the address then carries; Tab
 * reaches one item, the arrow keys lead from it along the track and to the tracks above and below, Home and End to
 * the first and last of the track.
 */
export function Lanes(props: LanesProps) {
  const { t } = useLingui();
  const { tracks, range, axisView } = props;
  const scroller = useRef<HTMLDivElement>(null);
  useEffect(() => axisView.attach(scroller.current!), [axisView]);

  const navigate = useNavigate();
  const selectedId = getSelectedId(useSearch({ strict: false }));
  const select = (item: LaneItem) => {
    const search = item.kind === "diaryEntry" ? { entry: item.entry.id } : { source: item.id };
    void navigate({ to: ".", search, replace: true });
  };
  const [focusedId, setFocusedId] = useState<string | null>(null);
  const hasItem = (id: string | null) => tracks.some((track) => track.laneItems.some((item) => item.id === id));
  const firstId = tracks.find((track) => track.laneItems.length > 0)?.laneItems[0]?.id ?? null;
  const tabStopId = [focusedId, selectedId].find(hasItem) ?? firstId;

  const onKeyDown = (event: KeyboardEvent<HTMLUListElement>) => {
    const fromId = (event.target as HTMLElement).getAttribute(ITEM_ID_ATTRIBUTE);
    const targetId = fromId && findItemIdForKey(tracks, fromId, event.key);
    if (!targetId) return;
    event.preventDefault();
    const target = event.currentTarget.querySelector<HTMLElement>(`[${ITEM_ID_ATTRIBUTE}="${CSS.escape(targetId)}"]`);
    target?.focus();
  };
  return (
    <section
      className={styles.lanes}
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
          onFocus={(event) => setFocusedId((event.target as HTMLElement).getAttribute(ITEM_ID_ATTRIBUTE))}
        >
          {tracks.map((track) => (
            <TrackRow
              key={track.device?.id ?? "loose"}
              track={track}
              view={props.view}
              selectedId={track.laneItems.some((item) => item.id === selectedId) ? selectedId : null}
              tabStopId={track.laneItems.some((item) => item.id === tabStopId) ? tabStopId : null}
              onSelect={select}
            />
          ))}
        </ul>
      </div>
    </section>
  );
}

/**
 * The ruler above the tracks: the heading of the heads' column, the times, and the lines of the times down over all
 * tracks. Of the zoom, React hears only the step between two times; the rest is one CSS variable on the scrolling
 * element.
 */
function Ruler({ range, axisView }: Pick<LanesProps, "range" | "axisView">) {
  const tickStepDurationMs = useSyncExternalStore(axisView.subscribe, () => axisView.getSnapshot().tickStepDurationMs);
  const ticks = tickStepDurationMs > 0 ? getTickPlainDateTimeMsList(range, tickStepDurationMs) : [];
  return (
    <>
      <div className={styles.ruler}>
        <h2 className={styles.rulerHead} {...{ [AXIS_HEAD_ATTRIBUTE]: "" }}>
          <Trans comment="Heading of the column with the devices in front of the time axis">Gerät und Uhr</Trans>
        </h2>
        <div className={styles.times} aria-hidden="true">
          {ticks.map((tick) => (
            <span key={tick} className={styles.time} style={toCSSVars({ at: toPercent(getShare(range, tick)) })}>
              {toPlainTimeString(tick).slice(0, 5)}
            </span>
          ))}
        </div>
      </div>
      <div className={styles.gridLines} aria-hidden="true">
        {ticks.map((tick) => (
          <i key={tick} className={styles.gridLine} style={toCSSVars({ at: toPercent(getShare(range, tick)) })} />
        ))}
      </div>
    </>
  );
}
