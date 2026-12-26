import type { DeviceView } from "../../../shared/api.ts";
import { KIND_ICON } from "../../platform/index.ts";
import { Icon } from "../../ui/index.ts";
import styles from "./DeviceClockName.module.css";

/**
 * The first cell of a device's row in the table of clocks: the icon of its kind on a round ground, as in the head of
 * its track, and its name on one line. The heading of the row.
 */
export function DeviceClockName({ device }: { device: DeviceView }) {
  return (
    <th scope="row">
      <span className={styles.deviceClockName}>
        <span className={styles.kindIcon} data-kind={device.sourceKind}>
          <Icon name={KIND_ICON[device.sourceKind]} />
        </span>
        {/* plain: the header cell says what it is; this only cuts a long name off at the edge */}
        <span className={styles.label}>{device.label}</span>
      </span>
    </th>
  );
}
