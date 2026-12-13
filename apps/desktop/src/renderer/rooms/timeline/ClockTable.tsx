import { Trans, useLingui } from "@lingui/react/macro";
import { useState } from "react";
import type { DeviceRow, ProposalRow, SessionView } from "../../../shared/api.ts";
import { formatErrorLine } from "../../errors/index.ts";
import { findDeviceProposal, type Platform } from "../../platform/index.ts";
import { showToast, Table } from "../../ui/index.ts";
import { ClockOffsetRow } from "./ClockOffsetRow.tsx";
import { ClockRow } from "./ClockRow.tsx";
import { useSessionChange } from "./useSessionChange.ts";
import styles from "./ClockTable.module.css";

/**
 * The table of clocks in the work area: one row per device that has a clock, the reference clock first. Each row
 * says how far the clock is off and what that follows from, and offers what can be done about it (`ClockRow`). One
 * row at a time can turn into fields for typing the offset by hand (`ClockOffsetRow`); as they close, the focus goes
 * back to the row's menu. The row to look at now is set off: the first whose suggestion waits, or the one whose
 * suggestion was accepted a moment ago.
 */
export function ClockTable({ view }: { view: SessionView }) {
  const { i18n, t } = useLingui();
  const [editedDeviceId, setEditedDeviceId] = useState<string | null>(null);
  // The device whose row lost what held the focus (its fields closed, its “Übernehmen” went): the row takes it back.
  const [refocusedDeviceId, setRefocusedDeviceId] = useState<string | null>(null);
  // The device whose suggestion was accepted last, here and now: its row says “eben übernommen”.
  const [justSyncedDeviceId, setJustSyncedDeviceId] = useState<string | null>(null);
  const sessionChangeMutation = useSessionChange(view.session.id);
  const changeClock = (call: (platform: Platform) => Promise<SessionView>) =>
    sessionChangeMutation.mutate(call, { onError: (error) => showToast({ text: formatErrorLine(error, i18n) }) });
  const acceptProposal = (deviceId: string, proposal: ProposalRow) =>
    sessionChangeMutation.mutate((platform) => platform.confirmAnchor(proposal.anchorId), {
      onSuccess: () => {
        setJustSyncedDeviceId(deviceId);
        setRefocusedDeviceId(deviceId);
      },
      onError: (error) => showToast({ text: formatErrorLine(error, i18n) }),
    });
  // The reference clock first, as in the tracks above; the others keep their order.
  const devices = [...view.devices].sort((a, b) => Number(b.isReference) - Number(a.isReference));
  const currentDeviceId = findCurrentDeviceId(devices, view, justSyncedDeviceId);
  return (
    <Table
      className={styles.clockTable}
      captionHidden
      caption={t({ comment: "Name of the table of clocks in the room “Zeitachse”", message: "Uhren der Geräte" })}
    >
      <ClockTableHead />
      <tbody>
        {devices.map((device) =>
          device.id === editedDeviceId ? (
            <ClockOffsetRow
              key={device.id}
              device={device}
              onChange={changeClock}
              onClose={() => {
                setEditedDeviceId(null);
                setRefocusedDeviceId(device.id);
              }}
            />
          ) : (
            <ClockRow
              key={device.id}
              device={device}
              view={view}
              onChange={changeClock}
              onAcceptProposal={(proposal) => acceptProposal(device.id, proposal)}
              onEditOffset={() => setEditedDeviceId(device.id)}
              takesFocus={device.id === refocusedDeviceId}
              isCurrent={device.id === currentDeviceId}
              isJustSynced={device.id === justSyncedDeviceId}
            />
          ),
        )}
      </tbody>
    </Table>
  );
}

/** The headings of the table of clocks; the column with the buttons has a name for screen readers only. */
function ClockTableHead() {
  const { t } = useLingui();
  return (
    <thead>
      <tr>
        {/* lingui-set comment="Column heading in the table of clocks in the room “Zeitachse”" */}
        <th scope="col">{t`Gerät`}</th>
        <th scope="col">{t`Abweichung`}</th>
        <th scope="col">{t`Abgleich`}</th>
        {/* lingui-reset */}
        <th scope="col">
          <span data-visually-hidden>
            <Trans comment="Heading, read out only, of the column with the buttons in the table of clocks">
              Aktionen
            </Trans>
          </span>
        </th>
      </tr>
    </thead>
  );
}

/**
 * The device whose row is set off: the one whose suggestion was accepted a moment ago, as long as its clock is still
 * synced (not after undo), else the first whose suggestion waits for a decision.
 *
 * @returns `null` when no row is to be looked at in particular.
 */
function findCurrentDeviceId(
  devices: readonly DeviceRow[],
  view: SessionView,
  justSyncedDeviceId: string | null,
): string | null {
  const justSyncedDevice = devices.find((device) => device.id === justSyncedDeviceId);
  if (justSyncedDevice && justSyncedDevice.offsetMs !== null) return justSyncedDevice.id;
  const isWaiting = (device: DeviceRow) =>
    !device.isReference && device.offsetMs === null && findDeviceProposal(device, view) !== null;
  return devices.find(isWaiting)?.id ?? null;
}
