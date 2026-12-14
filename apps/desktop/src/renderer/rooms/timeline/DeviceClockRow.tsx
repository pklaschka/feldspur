import { Trans, useLingui } from "@lingui/react/macro";
import { useEffect, useRef, type ReactNode } from "react";
import type { DeviceClockState, DeviceRow, SessionView } from "../../../shared/api.ts";
import { formatDurationDigitsWithDays } from "../../i18n/index.ts";
import { getDeviceClockState, type Platform } from "../../platform/index.ts";
import { Button } from "../../ui/index.ts";
import { DeviceClockName } from "./DeviceClockName.tsx";
import { DeviceClockBasis } from "./DeviceClockBasis.tsx";
import { DeviceClockMenu } from "./DeviceClockMenu.tsx";
import styles from "./DeviceClockRow.module.css";

/** The button “⋯” at the end of the row, which opens `DeviceClockMenu`. */
const MENU_BUTTON_SELECTOR = 'button[aria-haspopup="menu"]';

/** Properties of `DeviceClockRow`. */
export interface DeviceClockRowProps {
  device: DeviceRow;
  view: SessionView;
  /** Makes a change to the device's clock; the caller reports what fails. */
  onChange: (call: (platform: Platform) => Promise<SessionView>) => void;
  /** Turns the row into the fields for typing the offset. */
  onEditOffset: () => void;
  /**
   * The row stands in for the fields of `DeviceClockOffsetRow` that just closed: the focus, which was in them, goes to the
   * row's menu, from where typing was started.
   */
  takesFocus?: boolean;
}

/**
 * One device in the table of clocks: its name, how far its clock is off (“geht 2:47 vor”), what that follows from
 * (`DeviceClockBasis`), and at the end what can be done: “Uhr stimmt” for a clock without a sync, and the menu “⋯”. The
 * reference clock has neither an offset nor actions; another device's menu makes that one the reference.
 * With `takesFocus` the row takes the focus as it appears, on its menu button.
 */
export function DeviceClockRow({ device, view, onChange, onEditOffset, takesFocus }: DeviceClockRowProps) {
  const deviceClockState = getDeviceClockState(device, view);
  const row = useRef<HTMLTableRowElement>(null);
  useEffect(() => {
    // As the row comes back (it is new then, or turns into the one): the fields left the DOM with the focus in them,
    // which would otherwise fall to the page.
    if (takesFocus) row.current?.querySelector<HTMLElement>(MENU_BUTTON_SELECTOR)?.focus();
  }, [takesFocus]);
  return (
    <tr ref={row} className={styles.deviceClockRow}>
      <DeviceClockName device={device} />
      <td>
        <DeviceClockOffset deviceClockState={deviceClockState} />
      </td>
      <td>
        <DeviceClockBasis device={device} view={view} deviceClockState={deviceClockState} />
      </td>
      <td>
        {deviceClockState.kind !== "reference" && (
          <span className={styles.actions}>
            {deviceClockState.kind === "unsynced" && (
              <Button
                size="sm"
                tooltip={
                  <Trans comment="Tooltip of “Uhr stimmt” in the table of clocks">
                    Die Uhr dieses Geräts ging richtig. Seine Dateien gelten dann als sicher.
                  </Trans>
                }
                onClick={() => onChange((platform) => platform.setDeviceOffset(device.id, 0))}
              >
                <Trans comment="Button in the table of clocks: this device's clock showed the right time, no offset">
                  Uhr stimmt
                </Trans>
              </Button>
            )}
            <DeviceClockMenu device={device} onChange={onChange} onEditOffset={onEditOffset} />
          </span>
        )}
      </td>
    </tr>
  );
}

/** The cell “Abweichung”: how far a synced clock is off and which way; a dash for every other clock. */
function DeviceClockOffset({ deviceClockState }: { deviceClockState: DeviceClockState }): ReactNode {
  const { i18n } = useLingui();
  const aheadOfReferenceMs = deviceClockState.aheadOfReferenceMs ?? 0;
  if (deviceClockState.kind !== "synced") return <span className={styles.none}>–</span>;
  const offset = <b className={styles.offset}>{formatDurationDigitsWithDays(aheadOfReferenceMs, i18n.locale)}</b>;
  if (aheadOfReferenceMs === 0)
    return <Trans comment="A device's clock shows the same time as the reference clock">geht richtig</Trans>;
  return aheadOfReferenceMs < 0 ? (
    <Trans comment="A device's clock runs behind the reference clock by {offset} (m:ss, with whole days in front)">
      geht {offset} nach
    </Trans>
  ) : (
    <Trans comment="A device's clock runs ahead of the reference clock by {offset} (m:ss, with whole days in front)">
      geht {offset} vor
    </Trans>
  );
}
