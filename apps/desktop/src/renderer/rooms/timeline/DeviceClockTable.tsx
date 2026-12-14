import { Trans, useLingui } from "@lingui/react/macro";
import { useState } from "react";
import type { SessionView } from "../../../shared/api.ts";
import { formatErrorLine } from "../../errors/index.ts";
import type { Platform } from "../../platform/index.ts";
import { showToast, Table } from "../../ui/index.ts";
import { DeviceClockOffsetRow } from "./DeviceClockOffsetRow.tsx";
import { DeviceClockRow } from "./DeviceClockRow.tsx";
import { useSessionChangeMutation } from "./useSessionChangeMutation.ts";
import styles from "./DeviceClockTable.module.css";

/**
 * The table of clocks in the task panel: one row per device that has a clock, the reference clock first. Each row
 * says how far the clock is off and what that follows from, and offers what can be done about it (`DeviceClockRow`). One
 * row at a time can turn into fields for typing the offset by hand (`DeviceClockOffsetRow`); as they close, the focus goes
 * back to the row's menu.
 */
export function DeviceClockTable({ view }: { view: SessionView }) {
  const { i18n, t } = useLingui();
  const [editedDeviceId, setEditedDeviceId] = useState<string | null>(null);
  // The device whose fields closed last: its row gets the focus back that was in the fields.
  const [lastEditedDeviceId, setLastEditedDeviceId] = useState<string | null>(null);
  const sessionChangeMutation = useSessionChangeMutation(view.session.id);
  const changeClock = (call: (platform: Platform) => Promise<SessionView>) =>
    sessionChangeMutation.mutate(call, { onError: (error) => showToast({ text: formatErrorLine(error, i18n) }) });
  // The reference clock first, as in the tracks above; the others keep their order.
  const devices = [...view.devices].sort((a, b) => Number(b.isReference) - Number(a.isReference));
  return (
    <Table
      className={styles.deviceClockTable}
      captionHidden
      caption={t({ comment: "Name of the table of clocks in the room “Zeitachse”", message: "Uhren der Geräte" })}
    >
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
      <tbody>
        {devices.map((device) =>
          device.id === editedDeviceId ? (
            <DeviceClockOffsetRow
              key={device.id}
              device={device}
              onChange={changeClock}
              onClose={() => {
                setEditedDeviceId(null);
                setLastEditedDeviceId(device.id);
              }}
            />
          ) : (
            <DeviceClockRow
              key={device.id}
              device={device}
              view={view}
              onChange={changeClock}
              onEditOffset={() => setEditedDeviceId(device.id)}
              takesFocus={device.id === lastEditedDeviceId}
            />
          ),
        )}
      </tbody>
    </Table>
  );
}
