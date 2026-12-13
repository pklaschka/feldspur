import { Plural, Trans } from "@lingui/react/macro";
import { memo } from "react";
import type { SessionView } from "../../../shared/api.ts";
import { getDeviceClockState, KIND_ICON } from "../../platform/index.ts";
import { Icon } from "../../ui/index.ts";
import { AXIS_HEAD_ATTRIBUTE } from "./axisView.ts";
import { ClockLine } from "./ClockLine.tsx";
import { LaneItem } from "./LaneItem.tsx";
import type { LaneItem as Item, Track } from "./tracks.ts";
import styles from "./TrackRow.module.css";

/** Properties of `TrackRow`. */
export interface TrackRowProps {
  track: Track;
  /** The session: its anchors and suggestions say how the device's clock stands. */
  view: SessionView;
  /** Id of the selected item, if it lies on this track. */
  selectedId: string | null;
  /** Id of the item Tab reaches, if it lies on this track. */
  tabStopId: string | null;
  onSelect: (item: Item) => void;
}

/**
 * One track of the time axis: in front the head with the device (icon of its kind, name, how its clock stands), then
 * the lane with everything of the device that has a position. The head stays in place while the lane scrolls. A diary
 * says how many entries it holds instead of a clock; files without a device share a track “Ohne Gerät”.
 */
export const TrackRow = memo(function TrackRow(props: TrackRowProps) {
  const { track, view } = props;
  const { device } = track;
  const kind = device?.kind ?? "other";
  const entryCount = track.laneItems.filter((item) => item.kind === "diaryEntry").length;
  return (
    <li className={styles.trackRow}>
      <div className={styles.head} {...{ [AXIS_HEAD_ATTRIBUTE]: "" }}>
        <span className={styles.kind} data-kind={kind}>
          <Icon name={KIND_ICON[kind]} />
        </span>
        <div className={styles.text}>
          <h3 className={styles.name}>
            {device?.label ?? <Trans comment="Name of the track for files that belong to no device">Ohne Gerät</Trans>}
          </h3>
          <div className={styles.clock}>
            {kind === "diary" ? (
              <Plural
                comment="In the head of the diary's track: how many of its entries lie on the time axis"
                value={entryCount}
                one="# Eintrag"
                other="# Einträge"
              />
            ) : (
              device && <ClockLine state={getDeviceClockState(device, view)} />
            )}
          </div>
        </div>
      </div>
      <div className={styles.lane}>
        {track.laneItems.map((item) => (
          <LaneItem
            key={item.id}
            item={item}
            isSelected={item.id === props.selectedId}
            isTabStop={item.id === props.tabStopId}
            onSelect={props.onSelect}
          />
        ))}
      </div>
    </li>
  );
});
