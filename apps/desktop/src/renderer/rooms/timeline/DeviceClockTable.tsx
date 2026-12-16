import { Trans, useLingui } from "@lingui/react/macro";
import { useState } from "react";
import { NOTIFYING_STEP } from "../../../shared/steps.ts";
import type { DeviceView, ProposalView, SessionView } from "../../../shared/api.ts";
import { formatErrorLine } from "../../errors/index.ts";
import { findDeviceProposal, type Platform } from "../../platform/index.ts";
import { showToast, Table } from "../../ui/index.ts";
import { DeviceClockOffsetRow } from "./DeviceClockOffsetRow.tsx";
import { DeviceClockRow, type RowFocusRequest } from "./DeviceClockRow.tsx";
import { hasFruitlessAnalysis } from "./proposals.ts";
import { useSessionChangeMutation } from "./useSessionChangeMutation.ts";
import { setSyncedClockUndoMessageText } from "./syncedClockMessage.ts";
import styles from "./DeviceClockTable.module.css";

/** Properties of `DeviceClockTable`. */
export interface DeviceClockTableProps {
  sessionView: SessionView;
  /** The devices whose suggestions were accepted here a moment ago, in this room; their rows say “eben übernommen” or “eben gesetzt”. */
  justSyncedDeviceIds: readonly string[];
  /** Notes which devices' suggestions were just accepted (by the button “Übernehmen” of a row). */
  onProposalsAccepted: (deviceIds: readonly string[]) => void;
  /**
   * The device whose row takes the focus as the table appears, if the focus fell to the page (the pane “Zur Kontrolle
   * anhören” of its suggestion or its anchor, or its flow “Anker setzen” or “Feinabgleich”, went with the focus in it);
   * `null`: none.
   */
  initialFocusDeviceId?: string | null;
}

/**
 * The table of clocks in the task panel: one row per device that has a clock, the reference clock first. Each row
 * says how far the clock is off and what that follows from, and offers what can be done about it (`DeviceClockRow`). One
 * row at a time can turn into fields for typing the offset by hand (`DeviceClockOffsetRow`); as they close, the focus goes
 * back to the row's menu, as it does when “Übernehmen” goes after accepting. The row to look at now is set off: the
 * one whose suggestion was accepted a moment ago, else the first whose suggestion waits.
 */
export function DeviceClockTable(props: DeviceClockTableProps) {
  const { sessionView, justSyncedDeviceIds, onProposalsAccepted, initialFocusDeviceId } = props;
  const { i18n, t } = useLingui();
  const [editedDeviceId, setEditedDeviceId] = useState<string | null>(null);
  // The row that lost what held the focus (its fields closed, its “Übernehmen” went) takes it back.
  const [rowFocusRequest, setRowFocusRequest] = useState<RowFocusRequest | null>(
    initialFocusDeviceId ? { deviceId: initialFocusDeviceId, onlyIfFocusLost: true } : null,
  );
  const sessionChangeMutation = useSessionChangeMutation(sessionView.session.id);
  const changeClock = (call: (platform: Platform) => Promise<SessionView>) =>
    sessionChangeMutation.mutate(call, { onError: (error) => showToast({ text: formatErrorLine(error, i18n) }) });
  const acceptProposal = (deviceId: string, proposal: ProposalView) => {
    // A second click while the first one runs would accept a suggestion that is about to be settled, and fail.
    if (sessionChangeMutation.isPending) return;
    sessionChangeMutation.mutate((platform) => platform.confirmAnchor(proposal.anchorId), {
      onSuccess: (acceptedView) => {
        setSyncedClockUndoMessageText(NOTIFYING_STEP.proposalConfirmed, deviceId, sessionView, acceptedView, i18n);
        onProposalsAccepted([deviceId]);
        setRowFocusRequest({ deviceId });
      },
      // The button stays, and with it the focus.
      onError: (error) => showToast({ text: formatErrorLine(error, i18n) }),
    });
  };
  // The reference clock first, as in the tracks above; the others keep their order.
  const devices = [...sessionView.devices].sort((a, b) => Number(b.isReference) - Number(a.isReference));
  const currentDeviceId = findCurrentDeviceId(devices, sessionView, justSyncedDeviceIds);
  return (
    <Table
      className={styles.deviceClockTable}
      captionHidden
      caption={t({ comment: "Name of the table of clocks in the room “Zeitachse”", message: "Uhren der Geräte" })}
    >
      <DeviceClockTableHead />
      <tbody>
        {devices.map((device) =>
          device.id === editedDeviceId ? (
            <DeviceClockOffsetRow
              key={device.id}
              device={device}
              onChange={changeClock}
              onClose={() => {
                setEditedDeviceId(null);
                setRowFocusRequest({ deviceId: device.id });
              }}
            />
          ) : (
            <DeviceClockRow
              key={device.id}
              device={device}
              sessionView={sessionView}
              onChange={changeClock}
              onAcceptProposal={(proposal) => acceptProposal(device.id, proposal)}
              onEditOffset={() => setEditedDeviceId(device.id)}
              focusRequest={rowFocusRequest?.deviceId === device.id ? rowFocusRequest : null}
              isCurrent={device.id === currentDeviceId}
              isJustSynced={justSyncedDeviceIds.includes(device.id)}
            />
          ),
        )}
      </tbody>
    </Table>
  );
}

/** The headings of the table of clocks; the column with the buttons has a name for screen readers only. */
function DeviceClockTableHead() {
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
 * The device whose row is set off: the first whose suggestion was accepted a moment ago, as long as its clock is
 * still synced (not after undo), else the first whose suggestion waits for a decision, else the first for which the
 * search found nothing and an anchor is the way on.
 *
 * @returns `null` when no row is to be looked at in particular.
 */
function findCurrentDeviceId(
  devices: readonly DeviceView[],
  sessionView: SessionView,
  justSyncedDeviceIds: readonly string[],
): string | null {
  const isStillSynced = (device: DeviceView) => justSyncedDeviceIds.includes(device.id) && device.offsetMs !== null;
  const justSyncedDevice = devices.find(isStillSynced);
  if (justSyncedDevice) return justSyncedDevice.id;
  const isWaiting = (device: DeviceView) =>
    !device.isReference && device.offsetMs === null && findDeviceProposal(device, sessionView) !== null;
  const waitingDevice = devices.find(isWaiting);
  if (waitingDevice) return waitingDevice.id;
  const isLeftWithoutProposal = (device: DeviceView) =>
    !device.isReference && device.offsetMs === null && hasFruitlessAnalysis(device, sessionView);
  return devices.find(isLeftWithoutProposal)?.id ?? null;
}
