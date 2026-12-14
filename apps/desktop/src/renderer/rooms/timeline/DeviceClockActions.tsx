import { Trans } from "@lingui/react/macro";
import type { DeviceClockState, DeviceRow, ProposalRow, SessionView } from "../../../shared/api.ts";
import type { Platform } from "../../platform/index.ts";
import { Button } from "../../ui/index.ts";
import { DeviceClockMenu } from "./DeviceClockMenu.tsx";
import { isClearProposal } from "./proposals.ts";
import styles from "./DeviceClockActions.module.css";

/** Properties of `DeviceClockActions`. */
export interface DeviceClockActionsProps {
  device: DeviceRow;
  deviceClockState: DeviceClockState;
  /** The suggestion that counts for the device; `null`: none waits. */
  proposal: ProposalRow | null;
  /** Makes a change to the device's clock; the caller reports what fails. */
  onChange: (call: (platform: Platform) => Promise<SessionView>) => void;
  /** Accepts the suggestion as the device's anchor. */
  onAcceptProposal: (proposal: ProposalRow) => void;
  /** Turns the row into the fields for typing the offset. */
  onEditOffset: () => void;
}

/**
 * What can be done about a device's clock, at the end of its row in the table of clocks: “Übernehmen” where a
 * suggestion waits (the row's main button when the audio tracks matched clearly), “Uhr stimmt” for a clock without a
 * sync and without a suggestion, and the menu “⋯”. The reference clock has no actions.
 */
export function DeviceClockActions(props: DeviceClockActionsProps) {
  const { device, deviceClockState, proposal, onChange, onAcceptProposal, onEditOffset } = props;
  if (deviceClockState.kind === "reference") return null;
  return (
    <span className={styles.deviceClockActions}>
      {deviceClockState.kind === "proposed" && proposal && (
        <Button
          size="sm"
          variant={isClearProposal(proposal) ? "primary" : "default"}
          onClick={() => onAcceptProposal(proposal)}
        >
          <Trans
            context="suggestion"
            comment="Button in the table of clocks: accepts the suggested offset of this device's clock as an anchor"
          >
            Übernehmen
          </Trans>
        </Button>
      )}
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
      <DeviceClockMenu
        device={device}
        proposal={deviceClockState.kind === "proposed" ? proposal : null}
        onChange={onChange}
        onEditOffset={onEditOffset}
      />
    </span>
  );
}
