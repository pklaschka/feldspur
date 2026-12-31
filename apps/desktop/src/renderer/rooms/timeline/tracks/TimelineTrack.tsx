import { Plural, Trans } from "@lingui/react/macro";
import { memo } from "react";
import { SOURCE_KIND_ICON } from "../../../platform/index.ts";
import { Badge, DeviceClockStatus, Icon } from "../../../ui/index.ts";
import { AnchorMark } from "../anchors/AnchorMark.tsx";
import { TRACK_HEADER_ATTRIBUTE } from "../axis/timelineViewport.ts";
import type { Envelope } from "../../../session/index.ts";
import { TimelineItemButton } from "./TimelineItemButton.tsx";
import type { TimelineItem, Track } from "./tracks.ts";
import { PendingAnchorMark } from "../placementPreview/PendingAnchorMark.tsx";
import { PlacementChangeLabel } from "../placementPreview/PlacementChangeLabel.tsx";
import {
  getPreviousStartAxisFractionByItemId,
  type TrackPlacementPreview,
} from "../placementPreview/placementPreview.ts";
import { TimelineItemGhost } from "../placementPreview/TimelineItemGhost.tsx";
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
  /** For a diary's track: how many scan pages its scans have. `undefined` for every other track. */
  scanPageCount?: number;
  /**
   * For a diary's track: how many of its scan pages are not sorted yet, shown as “3 Scanseiten offen” beside the
   * number of entries; at 0 the head says “6 Scanseiten · 9 Einträge” instead. `undefined` for every other track.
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
      data-current={
        props.isCurrent || placementPreview?.pendingAnchorPoint?.anchorPointKind === "deviceClock" || undefined
      }
    >
      <TimelineTrackHeader
        track={track}
        scanPageCount={props.scanPageCount ?? 0}
        openScanPageCount={props.openScanPageCount ?? 0}
      />
      <div className={styles.trackLane}>
        {track.timelineItems.map((timelineItem) => (
          <TimelineItemButton
            key={timelineItem.id}
            timelineItem={timelineItem}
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
 * and how its clock stands (for a diary: its entries and scan pages, `DiaryTrackSummary`).
 */
function TimelineTrackHeader(props: { track: Track; scanPageCount: number; openScanPageCount: number }) {
  const { device, deviceClockState } = props.track;
  const sourceKind = device?.sourceKind ?? "other";
  return (
    <div className={styles.trackHeader} {...{ [TRACK_HEADER_ATTRIBUTE]: true }}>
      <span className={styles.sourceKindIcon} data-kind={sourceKind}>
        <Icon name={SOURCE_KIND_ICON[sourceKind]} />
      </span>
      <div className={styles.headerText}>
        <h3 className={styles.deviceName}>
          {device?.label ?? <Trans comment="Name of the track for files that belong to no device">Ohne Gerät</Trans>}
        </h3>
        <div className={styles.deviceClock}>
          {sourceKind === "diary" ? (
            <DiaryTrackSummary {...props} />
          ) : (
            deviceClockState && <DeviceClockStatus deviceClockState={deviceClockState} showAnchorIcon />
          )}
        </div>
      </div>
    </div>
  );
}

/**
 * What the head of a diary's track says in place of a clock, as in the design: while scan pages are open, the entries
 * on the axis and a badge “3 Scanseiten offen”; once all are sorted, “6 Scanseiten · 9 Einträge”; without scans only
 * the entries.
 */
function DiaryTrackSummary(props: { track: Track; scanPageCount: number; openScanPageCount: number }) {
  const { scanPageCount, openScanPageCount } = props;
  const diaryEntryCount = props.track.timelineItems.filter((timelineItem) => timelineItem.kind === "diaryEntry").length;
  const diaryEntryCountText = (
    <Plural
      comment="In the head of the diary's track: how many of its entries lie on the time axis"
      value={diaryEntryCount}
      one="# Eintrag"
      other="# Einträge"
    />
  );
  if (openScanPageCount > 0) {
    return (
      <>
        {diaryEntryCountText}
        <Badge tone="warn">
          <Plural
            comment="Badge in the head of the diary's track: how many scan pages (images or PDF pages of the diary) are not sorted yet"
            value={openScanPageCount}
            one="# Scanseite offen"
            other="# Scanseiten offen"
          />
        </Badge>
      </>
    );
  }
  if (scanPageCount === 0) return diaryEntryCountText;
  return (
    <>
      <Plural
        comment="In the head of the diary's track once every scan page is sorted, before “· 9 Einträge”: how many scan pages (images or PDF pages) its scans have"
        value={scanPageCount}
        one="# Scanseite"
        other="# Scanseiten"
      />
      {" · "}
      {diaryEntryCountText}
    </>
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
