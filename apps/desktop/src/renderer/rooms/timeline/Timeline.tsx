import { formatPlainDateTimeMs, toPlainDateString } from "@feldspur/core/time";
import { Trans, useLingui } from "@lingui/react/macro";
import { useNavigate, useSearch } from "@tanstack/react-router";
import { useEffect, useId, useRef, useSyncExternalStore, type MouseEvent } from "react";
import type { SessionView } from "../../../shared/api.ts";
import { playback } from "../../platform/index.ts";
import { formatDate } from "../../i18n/index.ts";
import { toCSSVars } from "../../ui/index.ts";
import {
  formatPercent,
  getAxisFraction,
  getPlainDateTimeMsAtAxisFraction,
  isAcrossDays,
  Playhead,
  toHourMinutePlainTimeString,
  type AxisRange,
} from "../../session/index.ts";
import { AnchorCard } from "./AnchorCard.tsx";
import { CollapsedTimelineTrack } from "./CollapsedTimelineTrack.tsx";
import { getScanPageCounts } from "./diary/diaryProgress.ts";
import { TRACK_HEADER_ATTRIBUTE, type TimelineViewport } from "./timelineViewport.ts";
import type { Envelope } from "../../session/index.ts";
import { EpisodeTrack } from "./EpisodeTrack.tsx";
import { TimelineItemHoverCard } from "./TimelineItemHoverCard.tsx";
import { getOpenTarget, getOpenTargetAddress } from "./open.ts";
import { TimelineTrack } from "./TimelineTrack.tsx";
import { useCurrentDeviceId } from "./useCurrentDeviceId.ts";
import type { TimelineItem, Track } from "./tracks.ts";
import { formatRulerTick } from "./ruler.ts";
import { useDrawnTicks } from "./useDrawnTicks.ts";
import { useItemFocus } from "./useItemFocus.ts";
import { useOpenAnchorId } from "./useOpenAnchor.ts";
import { useGetPlacementPreview } from "./useGetPlacementPreview.ts";
import styles from "./Timeline.module.css";

/** Properties of `Timeline`. */
export interface TimelineProps {
  tracks: readonly Track[];
  axisRange: AxisRange;
  viewport: TimelineViewport;
  /** Id for the scrolling element, which the frame on the minimap controls. */
  id: string;
  /** The session on the axis: its id for the addresses, its episodes for their row. */
  sessionView: SessionView;
  /** The envelopes of the session's analysed sound tracks, by the id of their source. */
  envelopes: Readonly<Record<string, Envelope>>;
  /**
   * `"diary"` while the task “Tagebuch” is open: the ruler's head names the stretch of time in sight instead of “Gerät
   * und Uhr”, the row “Aufnahmen, zum Vergleich” (`CollapsedTimelineTrack`) takes the place of the episodes, and of the
   * tracks only the diary's stay, set off, with the number of open scan pages. Without it, the whole axis.
   */
  focus?: "diary";
}

/**
 * The time axis itself: a ruler with the times and, below it, the episode track of a session that forms episodes
 * (`EpisodeTrack`) and one track per device (`TimelineTrack`), on one sheet. The
 * headers of the tracks stay in place at the left under “Gerät und Uhr”, the track lanes scroll sideways; the wheel
 * zooms around the pointer, Shift and the wheel scroll. A click puts the playhead where it lands and, on an item,
 * selects it, which the address then carries; a double click opens it where one goes on working with it, and a card at
 * the item under the pointer says more about it. The marks of the set anchors open the anchor's card (`AnchorCard`).
 * Tab reaches one item, the arrow keys lead from it along the track and to the tracks above and below, Home and End to
 * the first and last of the track.
 */
export function Timeline(props: TimelineProps) {
  const { t } = useLingui();
  const { axisRange, viewport, sessionView, focus } = props;
  const tracks = focus === "diary" ? props.tracks.filter(isDiaryTrack) : props.tracks;
  const scroller = useRef<HTMLDivElement>(null);
  // Syncs the viewport (outside React) with the element that scrolls.
  useEffect(() => viewport.attach(scroller.current!), [viewport]);

  const { selectedItemId, selectItem, openItem } = useSelectedItem(sessionView.session.id, focus);
  const { openAnchorId, openAnchor } = useOpenAnchorId();
  const anchorCardId = useId();
  const getPlacementPreview = useGetPlacementPreview(sessionView, axisRange);
  const currentDeviceId = useCurrentDeviceId(sessionView);
  const trackElements = useRef<HTMLUListElement>(null);
  const hoverCardId = useId();
  const itemFocus = useItemFocus(tracks, selectedItemId);
  return (
    <section
      className={styles.timeline}
      aria-label={t({
        comment: "Name of the region with the ruler and the tracks of all devices",
        message: "Zeitachse",
      })}
    >
      {/* eslint-disable-next-line jsx-a11y/click-events-have-key-events, jsx-a11y/no-static-element-interactions -- a click on the axis is a shortcut for the pointer; by keyboard, the playback commands move the playhead */}
      <div ref={scroller} id={props.id} className={styles.scroller} onClick={getSeekToPointer(viewport, axisRange)}>
        <RowsAboveTracks {...props} />
        {/* eslint-disable-next-line jsx-a11y/no-noninteractive-element-interactions -- keys and focus of the items inside are handled once for the list (roving tabindex, useItemFocus) */}
        <ul ref={trackElements} className={styles.tracks} {...itemFocus.trackListProps}>
          {tracks.map((track) => (
            <TimelineTrack
              key={track.device?.id ?? "withoutDevice"}
              track={track}
              selectedItemId={isItemOnTrack(track, selectedItemId) ? selectedItemId : null}
              tabStopItemId={isItemOnTrack(track, itemFocus.tabStopItemId) ? itemFocus.tabStopItemId : null}
              onSelect={selectItem}
              onOpen={openItem}
              envelopes={props.envelopes}
              hoverCardId={hoverCardId}
              openAnchorId={isAnchorOnTrack(track, openAnchorId) ? openAnchorId : null}
              anchorCardId={anchorCardId}
              onOpenAnchor={openAnchor}
              placementPreview={getPlacementPreview(track)}
              isCurrent={focus === "diary" || track.device?.id === currentDeviceId}
              {...(track.device?.sourceKind === "diary" && getScanPageCounts(sessionView.scanPages, track.sources))}
            />
          ))}
        </ul>
        <div className={styles.playheadLayer}>
          <Playhead axisRange={axisRange} />
        </div>
      </div>
      {/* Outside the scrolling element: a click on the card, which stays open under the pointer, must not seek. */}
      <TimelineItemHoverCard id={hoverCardId} tracks={tracks} container={trackElements} />
      <AnchorCard
        id={anchorCardId}
        sessionView={sessionView}
        onDeleted={itemFocus.focusTabStop}
        revealMark={viewport.revealUnlessLaidOut}
      />
    </section>
  );
}

/**
 * What lies above the tracks: the ruler, then the episode track of a session that forms episodes, or, while the task
 * “Tagebuch” is open, the row “Aufnahmen, zum Vergleich” with the recordings of all tracks.
 */
function RowsAboveTracks(props: TimelineProps) {
  const { sessionView, axisRange, viewport, focus } = props;
  return (
    <>
      <Ruler axisRange={axisRange} viewport={viewport} focus={focus} />
      {focus === "diary" ? (
        <CollapsedTimelineTrack tracks={props.tracks} />
      ) : (
        sessionView.session.episodes && (
          <EpisodeTrack sessionView={sessionView} axisRange={axisRange} viewport={viewport} />
        )
      )}
    </>
  );
}

/**
 * The ruler above the tracks: the heading of the headers' column, the times or days (`formatRulerTick`), and their
 * lines down over all tracks. Only the ticks in sight and some beside them are drawn (`useDrawnTicks`). On an axis over
 * several days the column also says from which day on one sees the tracks, so the day is there where the ruler has
 * times only.
 */
function Ruler({ axisRange, viewport, focus }: Pick<TimelineProps, "axisRange" | "viewport" | "focus">) {
  const { i18n } = useLingui();
  const { ticks, tickStep } = useDrawnTicks(axisRange, viewport);
  return (
    <>
      <div className={styles.ruler}>
        <div className={styles.rulerHeader} {...{ [TRACK_HEADER_ATTRIBUTE]: true }}>
          <h2 className={styles.rulerHeading}>
            {focus === "diary" ? (
              <VisibleRange axisRange={axisRange} viewport={viewport} />
            ) : (
              <Trans comment="Heading of the column with the devices in front of the time axis">Gerät und Uhr</Trans>
            )}
          </h2>
          {focus !== "diary" && isAcrossDays(axisRange) && (
            <FirstDateInSight axisRange={axisRange} viewport={viewport} />
          )}
        </div>
        <div className={styles.times} aria-hidden="true">
          {tickStep &&
            ticks.map((tickPlainDateTimeMs) => (
              <time
                key={tickPlainDateTimeMs}
                className={styles.time}
                dateTime={formatPlainDateTimeMs(tickPlainDateTimeMs)}
                style={toCSSVars({ "axis-fraction": formatPercent(getAxisFraction(axisRange, tickPlainDateTimeMs)) })}
              >
                {formatRulerTick(tickPlainDateTimeMs, tickStep, axisRange, i18n.locale)}
              </time>
            ))}
        </div>
      </div>
      <div className={styles.gridLines} aria-hidden="true">
        {ticks.map((tickPlainDateTimeMs) => (
          <span
            key={tickPlainDateTimeMs}
            className={styles.gridLine}
            style={toCSSVars({ "axis-fraction": formatPercent(getAxisFraction(axisRange, tickPlainDateTimeMs)) })}
          />
        ))}
      </div>
    </>
  );
}

/** The day at the left edge of what one sees, “ab 14.09.2026”, right in front of the ruler. */
function FirstDateInSight({ axisRange, viewport }: Pick<TimelineProps, "axisRange" | "viewport">) {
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
function VisibleRange({ axisRange, viewport }: Pick<TimelineProps, "axisRange" | "viewport">) {
  const { i18n } = useLingui();
  const { startPlainDateString, startPlainTimeString, endPlainDateString, endPlainTimeString } = useVisibleRange(
    axisRange,
    viewport,
  );
  const firstDateText = formatDate(startPlainDateString, i18n.locale);
  const lastDateText = formatDate(endPlainDateString, i18n.locale);
  const areDatesShown = isAcrossDays(axisRange);
  if (areDatesShown && startPlainDateString !== endPlainDateString) {
    return (
      // plain: one element, so that the days and the dash stay one line of text in the flex row of the ruler's head
      <span className={styles.timesInSight}>
        <time dateTime={startPlainDateString}>{firstDateText}</time> –{" "}
        <time dateTime={endPlainDateString}>{lastDateText}</time>
      </span>
    );
  }
  return (
    // plain: one element, so that the times and the dash stay one line of text in the flex row of the ruler's head
    <span className={styles.timesInSight}>
      {areDatesShown && (
        <>
          <time dateTime={startPlainDateString}>{firstDateText}</time>,{" "}
        </>
      )}
      <Trans comment="Head of the ruler while the task “Tagebuch” is open: the stretch of time in sight on the axis, as “10:00 – 11:00”">
        <time dateTime={startPlainTimeString}>{startPlainTimeString}</time> –{" "}
        <time dateTime={endPlainTimeString}>{endPlainTimeString}</time>
      </Trans>
    </span>
  );
}

/**
 * From when to when the tracks are in sight, by day and time. It follows zooming and scrolling; React draws anew only
 * when one of the texts changes.
 */
function useVisibleRange(axisRange: AxisRange, viewport: TimelineViewport) {
  const getStart = () => getPlainDateTimeMsAtAxisFraction(axisRange, viewport.getSnapshot().viewportStartAxisFraction);
  const getEnd = () => {
    const { viewportStartAxisFraction, viewportLengthAxisFraction } = viewport.getSnapshot();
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
    toPlainDateString(getPlainDateTimeMsAtAxisFraction(axisRange, viewport.getSnapshot().viewportStartAxisFraction)),
  );
}

/**
 * The selected item, which the address carries, with the functions that select an item and open one where one goes
 * on working with it. Both functions depend on the session and the router only, which keeps them stable: the compiler
 * keeps them, and the `memo` of the tracks holds.
 */
function useSelectedItem(sessionId: string, focus: TimelineProps["focus"]) {
  const navigate = useNavigate();
  const selectedItemId = getSelectedItemId(useSearch({ strict: false }));
  const selectItem = (item: TimelineItem) => {
    if (item.kind === "diaryEntry" && focus === "diary") {
      // The task “Tagebuch” shows the scan page of the entry: the scan page the address named before must go, or it
      // would stay in sight (`findDiaryPlace` takes `scan` before `diaryEntry`). What else the task holds stays.
      const diaryEntryId = item.diaryEntry.id;
      void navigate({
        to: ".",
        search: (previous) => ({
          ...previous,
          diaryEntry: diaryEntryId,
          scan: undefined,
          scanPageIndex: undefined,
          source: undefined,
        }),
        replace: true,
      });
      return;
    }
    const search = item.kind === "diaryEntry" ? { diaryEntry: item.diaryEntry.id } : { source: item.id };
    void navigate({ to: ".", search, replace: true });
  };
  const openItem = (item: TimelineItem) => {
    void navigate(getOpenTargetAddress(sessionId, getOpenTarget(item, playback.get().positionPlainDateTimeMs)));
  };
  return { selectedItemId, selectItem, openItem };
}

/** Whether the item with this id lies on the track; `null` lies on none. */
function isItemOnTrack(track: Track, itemId: string | null) {
  return track.timelineItems.some((timelineItem) => timelineItem.id === itemId);
}

/** Whether a point of the anchor with this id lies on the track; `null` lies on none. */
function isAnchorOnTrack(track: Track, anchorId: string | null) {
  return track.anchorPointPlacements.some(({ anchor }) => anchor.id === anchorId);
}

/**
 * Whether a track carries the diary, the only kind the axis keeps while the task “Tagebuch” is open: that of a diary,
 * or the track without a device once entries without a scan lie in it (a session without any diary scan,
 * `getTracks`), else the axis would show none of the entries.
 */
function isDiaryTrack(track: Track) {
  return (
    track.device?.sourceKind === "diary" ||
    (track.device === null && track.timelineItems.some((timelineItem) => timelineItem.kind === "diaryEntry"))
  );
}

/** The id of the selected item as the address names it: a file by `source`, a diary entry by `diaryEntry`. */
function getSelectedItemId(search: { source?: string; diaryEntry?: string }): string | null {
  if (search.diaryEntry) return `diary-entry-${search.diaryEntry}`;
  return search.source ?? null;
}

/**
 * The handler of a click anywhere on the axis, on an item too (which the click selects as well): it puts the playhead
 * where the click lands.
 */
function getSeekToPointer(viewport: TimelineViewport, axisRange: AxisRange) {
  return (event: MouseEvent<HTMLDivElement>) => {
    // Not from a header: its menu lies over the track lanes when open, and choosing from it is no click on the axis.
    if ((event.target as Element).closest(`[${TRACK_HEADER_ATTRIBUTE}]`)) return;
    const axisFraction = viewport.getAxisFractionAtClientX(event.clientX);
    if (axisFraction !== null) playback.seek(getPlainDateTimeMsAtAxisFraction(axisRange, axisFraction));
  };
}
