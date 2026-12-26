import { Trans, useLingui } from "@lingui/react/macro";
import { useState } from "react";
import { NOTIFYING_STEP } from "../../../shared/steps.ts";
import type { ProposalView, SessionView } from "../../../shared/api.ts";
import { useErrorToast } from "../../errors/index.ts";
import { Table } from "../../ui/index.ts";
import { DeviceClockOffsetRow } from "./DeviceClockOffsetRow.tsx";
import { DeviceClockRow, type RowFocusRequest } from "./DeviceClockRow.tsx";
import { useCurrentDeviceId } from "./useCurrentDeviceId.ts";
import { useDeviceClockCommands } from "./useDeviceClockCommands.ts";
import { useSessionChangeMutation, type SessionChange } from "./useSessionChangeMutation.ts";
import { setSyncedClockUndoMessageText } from "./syncedClockMessage.ts";
import styles from "./DeviceClockTable.module.css";

/** Properties of `DeviceClockTable`. */
export interface DeviceClockTableProps {
  sessionView: SessionView;
  /**
   * The devices whose suggestions were accepted here a moment ago, in this room; their rows say “eben übernommen” or
   * “eben gesetzt”.
   */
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
 * says how far the clock is off and what that follows from, and offers what can be done about it (`DeviceClockRow`).
 * One row at a time can turn into fields for typing the offset by hand (`DeviceClockOffsetRow`); as they close, the
 * focus goes back to the row's menu, as it does when “Übernehmen” goes after accepting. The keys of the task act on
 * the first row that waits (`useDeviceClockCommands`). The row to look at now is set
 * off, like its device's track on the axis (`useCurrentDeviceId`). For a session without a device with a clock (no file
 * yet) the task shows `NoDeviceClockNote` instead.
 */
export function DeviceClockTable(props: DeviceClockTableProps) {
  const { sessionView, justSyncedDeviceIds, onProposalsAccepted, initialFocusDeviceId } = props;
  const { t } = useLingui();
  const [editedDeviceId, setEditedDeviceId] = useState<string | null>(null);
  // The row that lost what held the focus (its fields closed, its “Übernehmen” went) takes it back.
  const [rowFocusRequest, setRowFocusRequest] = useState<RowFocusRequest | null>(
    initialFocusDeviceId ? { deviceId: initialFocusDeviceId, onlyIfFocusLost: true } : null,
  );
  const { changeClock, acceptProposal } = useDeviceClockChanges(
    sessionView.session.id,
    (deviceId, isRowTakingFocus) => {
      onProposalsAccepted([deviceId]);
      // The row's “Übernehmen” goes and its focus with it; accepted by the key, the focus stays where it was.
      if (isRowTakingFocus) setRowFocusRequest({ deviceId });
    },
  );
  // The reference clock first, as in the tracks above; the others keep their order.
  const devices = [...sessionView.devices].sort((a, b) => Number(b.isReference) - Number(a.isReference));
  const currentDeviceId = useCurrentDeviceId(sessionView);
  useDeviceClockCommands(devices, sessionView, (deviceId, proposal) => acceptProposal(deviceId, proposal, false));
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

/**
 * The sentence that stands in place of the table of clocks while the session has no device with a clock (no file yet):
 * an empty table would say nothing.
 */
export function NoDeviceClockNote() {
  return (
    <p className={styles.noDeviceClockNote}>
      <Trans comment="In the task “Uhren” in place of the table of clocks, while the session has no file and so no device with a clock">
        Dieser Einsatz hat noch kein Gerät mit Uhr. Sobald im Material Dateien liegen, steht hier je Gerät eine Zeile.
      </Trans>
    </p>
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
 * The changes the table makes to the clocks of a session: any of them (`changeClock`) and accepting a suggestion as
 * its device's anchor (`acceptProposal`), which leaves the message with “Rückgängig”. What fails is said in a toast.
 *
 * @param onProposalAccepted Called once a suggestion is accepted, with its device and whether the device's row shall
 *   take the focus (not when the key accepted it).
 */
function useDeviceClockChanges(
  sessionId: string,
  onProposalAccepted: (deviceId: string, isRowTakingFocus: boolean) => void,
) {
  const { i18n } = useLingui();
  const sessionChangeMutation = useSessionChangeMutation(sessionId);
  const showErrorToast = useErrorToast();
  const changeClock = (call: SessionChange) => sessionChangeMutation.mutate(call, { onError: showErrorToast });
  const acceptProposal = (deviceId: string, proposal: ProposalView, isRowTakingFocus = true) => {
    // A second click while the first one runs would accept a suggestion that is about to be settled, and fail.
    if (sessionChangeMutation.isPending) return;
    sessionChangeMutation.mutate((platform) => platform.confirmAnchor(proposal.anchorId), {
      onSuccess: (acceptedView) => {
        setSyncedClockUndoMessageText(NOTIFYING_STEP.proposalConfirmed, deviceId, acceptedView, i18n);
        onProposalAccepted(deviceId, isRowTakingFocus);
      },
      // The button stays, and with it the focus.
      onError: showErrorToast,
    });
  };
  return { changeClock, acceptProposal };
}
