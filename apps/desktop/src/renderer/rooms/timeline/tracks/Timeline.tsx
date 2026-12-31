import { useLingui } from "@lingui/react/macro";
import { useNavigate, useSearch } from "@tanstack/react-router";
import { useEffect, useId, useRef, type MouseEvent } from "react";
import type { SessionView } from "../../../../shared/api.ts";
import { playback } from "../../../platform/index.ts";
import { getPlainDateTimeMsAtAxisFraction, Playhead, type AxisRange } from "../../../session/index.ts";
import { AnchorCard } from "../anchors/AnchorCard.tsx";
import { CollapsedTimelineTrack } from "./CollapsedTimelineTrack.tsx";
import { getScanPageCounts } from "../diary/diaryProgress.ts";
import { TRACK_HEADER_ATTRIBUTE, type TimelineViewport } from "../axis/timelineViewport.ts";
import type { Envelope } from "../../../session/index.ts";
import { EpisodeTrack } from "../episodes/EpisodeTrack.tsx";
import { TimelineItemHoverCard } from "./TimelineItemHoverCard.tsx";
import { Ruler } from "../axis/Ruler.tsx";
import { getOpenTarget, getOpenTargetAddress } from "../open.ts";
import { TimelineTrack } from "./TimelineTrack.tsx";
import { useCurrentDeviceId } from "../deviceClocks/table/useCurrentDeviceId.ts";
import type { TimelineItem, Track } from "./tracks.ts";
import { useItemFocus } from "./useItemFocus.ts";
import { useOpenAnchorId } from "../anchors/useAnchorCard.ts";
import { useGetPlacementPreview } from "../placementPreview/useGetPlacementPreview.ts";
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
  const isDiaryOpen = focus === "diary";
  const tracks = isDiaryOpen ? props.tracks.filter(isDiaryTrack) : props.tracks;
  const scroller = useScroller(viewport);
  const { selectedItemId, selectItem, openItem } = useSelectedItem(sessionView.session.id, focus);
  const { openAnchorId, openAnchor } = useOpenAnchorId();
  const anchorCardId = useId();
  const getPlacementPreview = useGetPlacementPreview(sessionView, axisRange);
  const currentDeviceId = useCurrentDeviceId(sessionView);
  const trackElements = useRef<HTMLUListElement>(null);
  const hoverCardId = useId();
  const { tabStopItemId, trackListProps, focusTabStop } = useItemFocus(tracks, selectedItemId);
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
        <ul ref={trackElements} className={styles.tracks} {...trackListProps}>
          {tracks.map((track) => {
            const isCurrent = isDiaryOpen || track.device?.id === currentDeviceId;
            return (
              <TimelineTrack
                key={track.device?.id ?? "withoutDevice"}
                track={track}
                {...getItemIdsOnTrack(track, { selectedItemId, tabStopItemId })}
                onSelect={selectItem}
                onOpen={openItem}
                envelopes={props.envelopes}
                hoverCardId={hoverCardId}
                openAnchorId={getAnchorIdOnTrack(track, openAnchorId)}
                anchorCardId={anchorCardId}
                onOpenAnchor={openAnchor}
                placementPreview={getPlacementPreview(track)}
                isCurrent={isCurrent}
                {...getTrackScanPageCounts(track, sessionView)}
              />
            );
          })}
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
        onDeleted={focusTabStop}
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
  const isDiaryOpen = focus === "diary";
  const isEpisodeTrackShown = !isDiaryOpen && sessionView.session.episodes;
  return (
    <>
      <Ruler axisRange={axisRange} viewport={viewport} focus={focus} />
      {isDiaryOpen && <CollapsedTimelineTrack tracks={props.tracks} />}
      {isEpisodeTrackShown && <EpisodeTrack sessionView={sessionView} axisRange={axisRange} viewport={viewport} />}
    </>
  );
}

/** The ref for the element that scrolls. */
function useScroller(viewport: TimelineViewport) {
  const scroller = useRef<HTMLDivElement>(null);
  // Syncs the viewport (outside React) with the element that scrolls.
  useEffect(() => viewport.attach(scroller.current!), [viewport]);
  return scroller;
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

/** Which of these items lie on the track, by their ids; `null` for one that lies on another or that there is not. */
function getItemIdsOnTrack(track: Track, itemIds: { selectedItemId: string | null; tabStopItemId: string | null }) {
  const isOnTrack = (itemId: string | null) => track.timelineItems.some((timelineItem) => timelineItem.id === itemId);
  return {
    selectedItemId: isOnTrack(itemIds.selectedItemId) ? itemIds.selectedItemId : null,
    tabStopItemId: isOnTrack(itemIds.tabStopItemId) ? itemIds.tabStopItemId : null,
  };
}

/** How many scan pages a track of the diary holds, for its header (`getScanPageCounts`); nothing for another track. */
function getTrackScanPageCounts(track: Track, sessionView: SessionView) {
  return track.device?.sourceKind === "diary" ? getScanPageCounts(sessionView.scanPages, track.sources) : undefined;
}

/** The id of an anchor if a point of it lies on the track, else `null`. */
function getAnchorIdOnTrack(track: Track, anchorId: string | null): string | null {
  const isOnTrack = track.anchorPointPlacements.some(({ anchor }) => anchor.id === anchorId);
  return isOnTrack ? anchorId : null;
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
