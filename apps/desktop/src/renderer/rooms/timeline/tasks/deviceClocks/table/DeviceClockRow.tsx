import { Trans, useLingui } from "@lingui/react/macro";
import { useEffect, useRef, type ReactNode } from "react";
import type { DeviceClockState, DeviceView, ProposalView, SessionView } from "../../../../../../shared/api/index.ts";
import { formatDurationDigitsWithDays, isClockRight } from "../../../../../i18n/index.ts";
import type { Platform } from "../../../../../platform/index.ts";
import { NoValue, useSettle } from "../../../../../ui/index.ts";
import { DeviceClockActions } from "./DeviceClockActions.tsx";
import { DeviceClockName } from "./DeviceClockName.tsx";
import { DeviceClockBasis } from "./DeviceClockBasis.tsx";
import { findDeviceProposal, getDeviceClockState } from "../../../../../model/index.ts";
import styles from "./DeviceClockRow.module.css";

/** Asks the row of a device to take the focus; a new object for each request. */
export interface RowFocusRequest {
  deviceId: string;
  /**
   * Only rescues the focus: the row takes it only if it fell to the page (what held it left the DOM), not from a
   * control that still has it, such as the tab “Uhren”.
   */
  onlyIfFocusLost?: boolean;
}

/** Properties of `DeviceClockRow`. */
export interface DeviceClockRowProps {
  device: DeviceView;
  sessionView: SessionView;
  /** Makes a change to the device's clock; the caller reports what fails. */
  onChange: (call: (platform: Platform) => Promise<SessionView>) => void;
  /** Accepts the suggestion as the device's anchor. */
  onAcceptProposal: (proposal: ProposalView) => void;
  /** Turns the row into the fields for typing the offset. */
  onEditOffset: () => void;
  /**
   * The row stands in for something that just left with the focus in it (the fields of `DeviceClockOffsetRow`, the
   * button “Übernehmen”): the focus goes to the row's menu. A new object for each time, so the same row can take it
   * again.
   */
  focusRequest?: RowFocusRequest | null;
  /** The row to look at now: the next suggestion to decide, or the clock that was just synced. It is set off. */
  isCurrent?: boolean;
  /** The device's clock was synced a moment ago; the row says so and settles (`useSettle`). */
  isJustSynced?: boolean;
}

/** The button “⋯” at the end of the row, which opens `DeviceClockMenu`. */
const MENU_BUTTON_SELECTOR = 'button[aria-haspopup="menu"]';

/**
 * One device in the table of clocks: its name, how far its clock is off (“geht 2:47 vor”), what that follows from
 * (`DeviceClockBasis`), and at the end what can be done (`DeviceClockActions`). The reference clock has neither an
 * offset nor actions; another device's menu makes that one the reference. The current row is set off (`aria-current`).
 * With a `focusRequest` the row takes the focus on its menu button, as it appears or as the request comes.
 */
export function DeviceClockRow(props: DeviceClockRowProps) {
  const { device, sessionView, onChange, onAcceptProposal, onEditOffset, focusRequest, isCurrent, isJustSynced } =
    props;
  const deviceClockState = getDeviceClockState(device, sessionView);
  const proposal = findDeviceProposal(device, sessionView);
  // The row of a clock that was just synced is sage green for a moment, also when the row comes back from a flow.
  const row = useRef<HTMLTableRowElement>(null);
  useSettle(row, isJustSynced ? device.offsetMs : null, true);
  // Syncs the focus with the request to take it: the row's menu button gets it.
  useEffect(() => {
    // As the row comes back (it is new then, or turns into the one) or its “Übernehmen” goes: what held the focus left
    // the DOM with it, and the focus would otherwise fall to the page.
    if (!focusRequest) return;
    const isFocusLost = document.activeElement === null || document.activeElement === document.body;
    if (focusRequest.onlyIfFocusLost && !isFocusLost) return;
    row.current?.querySelector<HTMLElement>(MENU_BUTTON_SELECTOR)?.focus();
  }, [focusRequest]);
  return (
    <tr ref={row} className={styles.deviceClockRow} aria-current={isCurrent || undefined}>
      <DeviceClockName device={device} />
      <td>
        <DeviceClockOffset deviceClockState={deviceClockState} />
      </td>
      <td>
        <DeviceClockBasis
          device={device}
          sessionView={sessionView}
          deviceClockState={deviceClockState}
          proposal={proposal}
          isJustSynced={isJustSynced}
        />
      </td>
      <td>
        <DeviceClockActions
          device={device}
          sessionView={sessionView}
          deviceClockState={deviceClockState}
          proposal={proposal}
          onChange={onChange}
          onAcceptProposal={onAcceptProposal}
          onEditOffset={onEditOffset}
        />
      </td>
    </tr>
  );
}

/** The cell “Abweichung”: how far a synced clock is off and which way; a dash for every other clock. */
function DeviceClockOffset({ deviceClockState }: { deviceClockState: DeviceClockState }): ReactNode {
  const { i18n } = useLingui();
  const aheadOfReferenceMs = deviceClockState.aheadOfReferenceMs ?? 0;
  if (deviceClockState.kind !== "synced")
    return (
      <span className={styles.noOffset}>
        <NoValue>
          {deviceClockState.kind === "reference" ? (
            <Trans comment="Read out by screen readers in place of a dash, in the column “Abweichung”: this is the reference clock, which cannot be off">
              keine, das ist die Referenzuhr
            </Trans>
          ) : (
            <Trans comment="Read out by screen readers in place of a dash, in the column “Abweichung”: how far the device's clock is off is not known yet">
              Abweichung unbekannt
            </Trans>
          )}
        </NoValue>
      </span>
    );
  const clockOffsetDigits = (
    <b className={styles.offset}>{formatDurationDigitsWithDays(aheadOfReferenceMs, i18n.locale)}</b>
  );
  if (isClockRight(aheadOfReferenceMs))
    return <Trans comment="A device's clock shows the same time as the reference clock">geht richtig</Trans>;
  return aheadOfReferenceMs < 0 ? (
    <Trans comment="A device's clock runs behind the reference clock by {clockOffsetDigits} (m:ss, with whole days in front)">
      geht {clockOffsetDigits} nach
    </Trans>
  ) : (
    <Trans comment="A device's clock runs ahead of the reference clock by {clockOffsetDigits} (m:ss, with whole days in front)">
      geht {clockOffsetDigits} vor
    </Trans>
  );
}
