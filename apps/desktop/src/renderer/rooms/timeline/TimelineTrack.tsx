import { Plural, Trans } from "@lingui/react/macro";
import { memo } from "react";
import { KIND_ICON } from "../../platform/index.ts";
import { Badge, DeviceClockStatus, Icon } from "../../ui/index.ts";
import { AnchorMark } from "./AnchorMark.tsx";
import { TRACK_HEADER_ATTRIBUTE } from "./timelineViewport.ts";
import type { Envelope } from "./envelope.ts";
import { TimelineItemButton } from "./TimelineItemButton.tsx";
import type { TimelineItem, Track } from "./tracks.ts";
import { PendingAnchorMark } from "./PendingAnchorMark.tsx";
import { PlacementChangeLabel } from "./PlacementChangeLabel.tsx";
import { getPreviousStartAxisFractionByItemId, type TrackPlacementPreview } from "./placementPreview.ts";
import { TimelineItemGhost } from "./TimelineItemGhost.tsx";
import styles from "./TimelineTrack.module.css";

/** Properties of `TimelineTrack`. */
export interface TimelineTrackProps {
  track: Track;
  /** Id of the selected item, if it lies on this track. */
  selectedItemId: string | null;
  /** Id of the item Tab reaches, if it lies on this track. */
  tabStopItemId: string | null;
  /** Selects an item; keep it stable, or every row is drawn anew. */
  onSelect: (item: TimelineItem) => void;
  /** Opens an item (double click); keep it stable as well. */
  onOpen: (item: TimelineItem) => void;
  /** The envelopes of the session's analysed sound tracks, by the id of their source. */
  envelopes: Readonly<Record<string, Envelope>>;
  hoverCardId: string;
  /** Id of the anchor whose card is open, if one of its points lies on this track. */
  openAnchorId: string | null;
  /** Id of the card of an anchor (`AnchorCard`), which the marks open. */
  anchorCardId: string;
  /** Says which anchor the card is to show; keep it stable as well. */
  onOpenAnchor: (anchorId: string) => void;
  /** What the track shows while its device's clock changes or just changed; `null` for every other track. */
  placementPreview: TrackPlacementPreview | null;
  /**
   * The track's device is the one being worked on: the one whose row the table of clocks sets off
   * (`useCurrentDeviceId`), or the diary while the task “Tagebuch” is open.
   */
  isCurrent: boolean;
  /**
   * For the diary's track while the task “Tagebuch” is open: how many scan pages are not sorted yet, shown as
   * “3 Scanseiten offen” beside the number of entries (none at 0). `undefined` everywhere else.
   */
  openScanPageCount?: number;
}

/**
 * One track of the time axis: in front the header with the device (icon of its kind, name, how its clock stands),
 * then the track lane with everything of the device that has a position, and over it the marks of the anchors that tie
 * its files (`AnchorMark`). The header stays in place while the track lane scrolls. A diary says how many entries it
 * holds instead of a clock; files without a device share a track “Ohne Gerät”. In `memo`: selecting an item draws only
 * the tracks of the old and the new one anew.
 */
export const TimelineTrack = memo(function TimelineTrack(props: TimelineTrackProps) {
  const { track } = props;
  const { placementPreview } = props;
  const previousStartByItemId = getPreviousStartAxisFractionByItemId(placementPreview);
  return (
    <li
      className={styles.timelineTrack}
      // The track of the device that is being worked on stands out: the one whose row the table of clocks sets off,
      // and during “Anker setzen” the one whose anchor is being set.
      data-current={props.isCurrent || placementPreview?.pendingAnchorPoint?.pointNumber === 1 || undefined}
    >
      <TimelineTrackHeader track={track} openScanPageCount={props.openScanPageCount} />
      <div className={styles.trackLane}>
        {track.timelineItems.map((timelineItem) => (
          <TimelineItemButton
            key={timelineItem.id}
            item={timelineItem}
            isSelected={timelineItem.id === props.selectedItemId}
            isTabStop={timelineItem.id === props.tabStopItemId}
            onSelect={props.onSelect}
            onOpen={props.onOpen}
            envelope={timelineItem.kind === "recording" ? props.envelopes[timelineItem.id] : undefined}
            hoverCardId={props.hoverCardId}
            previousStartAxisFraction={previousStartByItemId.get(timelineItem.id)}
          />
        ))}
        {placementPreview && <PlacementPreview placementPreview={placementPreview} />}
        {track.anchorPointPlacements.map((anchorPointPlacement) => (
          <AnchorMark
            key={anchorPointPlacement.id}
            anchorPointPlacement={anchorPointPlacement}
            isOpen={anchorPointPlacement.anchor.id === props.openAnchorId}
            anchorCardId={props.anchorCardId}
            onOpen={props.onOpenAnchor}
          />
        ))}
      </div>
    </li>
  );
});

/**
 * The header of a track, which stays in place while the track lane scrolls: the icon of the device's kind, its name,
 * and how its clock stands (for a diary: how many entries it holds and, while the task “Tagebuch” is open, how many
 * scan pages are still open).
 */
function TimelineTrackHeader({ track, openScanPageCount }: { track: Track; openScanPageCount?: number }) {
  const { device, deviceClockState } = track;
  const kind = device?.kind ?? "other";
  const entryCount = track.timelineItems.filter((timelineItem) => timelineItem.kind === "diaryEntry").length;
  return (
    <div className={styles.trackHeader} {...{ [TRACK_HEADER_ATTRIBUTE]: true }}>
      <span className={styles.kindIcon} data-kind={kind}>
        <Icon name={KIND_ICON[kind]} />
      </span>
      <div className={styles.headerText}>
        <h3 className={styles.deviceName}>
          {device?.label ?? <Trans comment="Name of the track for files that belong to no device">Ohne Gerät</Trans>}
        </h3>
        <div className={styles.deviceClock}>
          {kind === "diary" ? (
            <>
              <Plural
                comment="In the head of the diary's track: how many of its entries lie on the time axis"
                value={entryCount}
                one="# Eintrag"
                other="# Einträge"
              />
              {openScanPageCount !== undefined && openScanPageCount > 0 && (
                <Badge tone="warn">
                  <Plural
                    comment="Badge in the head of the diary's track while the task “Tagebuch” is open: how many scan pages (images or PDF pages of the diary) are not sorted yet"
                    value={openScanPageCount}
                    one="# Scanseite offen"
                    other="# Scanseiten offen"
                  />
                </Badge>
              )}
            </>
          ) : (
            deviceClockState && <DeviceClockStatus deviceClockState={deviceClockState} showAnchorIcon />
          )}
        </div>
      </div>
    </div>
  );
}

/** The outlines, the mark of the first point and the label of a track's `TrackPlacementPreview`. */
function PlacementPreview({ placementPreview }: { placementPreview: TrackPlacementPreview }) {
  const { ghosts, ghostPlacement, pendingAnchorPoint, placementChange } = placementPreview;
  return (
    <>
      {ghosts.map((ghost) => (
        <TimelineItemGhost key={ghost.itemId} ghost={ghost} ghostPlacement={ghostPlacement} />
      ))}
      {pendingAnchorPoint && <PendingAnchorMark {...pendingAnchorPoint} />}
      {placementChange && <PlacementChangeLabel {...placementChange} />}
    </>
  );
}
