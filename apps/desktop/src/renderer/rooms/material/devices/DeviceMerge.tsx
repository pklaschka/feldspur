/**
 * The dialog “Mit anderem Gerät zusammenlegen”: puts all files of a device under another device of the session.
 */
import { Trans, useLingui } from "@lingui/react/macro";
import type { DeviceView, SessionView } from "../../../../shared/api/index.ts";
import { ChoiceDialog } from "../fileDialogs/index.ts";
import { useSessionChangeMutation } from "../../../files/index.ts";

/**
 * The dialog “Mit anderem Gerät zusammenlegen”: a choice among the other devices of the session. “Zusammenlegen”
 * moves all files of `device` to the chosen one, whose clock then applies to them, and `device` is gone; the step is
 * undone with the message that follows it. The caller holds `open`.
 */
export function DeviceMerge(props: {
  device: DeviceView;
  sessionView: SessionView;
  open: boolean;
  onClose: () => void;
}) {
  const { t } = useLingui();
  const sessionChangeMutation = useSessionChangeMutation(props.sessionView.session.id);
  const { id: mergedDeviceId, label: mergedDeviceLabel } = props.device;
  // The hook outlives the dialog; an error from last time must not greet the next opening.
  const closeDialog = () => {
    sessionChangeMutation.reset();
    props.onClose();
  };
  return (
    <ChoiceDialog
      open={props.open}
      onClose={closeDialog}
      title={t({
        comment: "Heading of the dialog that puts a device's files under another device",
        message: "Mit anderem Gerät zusammenlegen",
      })}
      description={
        <Trans comment="Merging devices: sentence below the heading; {mergedDeviceLabel}: the device that goes">
          Alle Dateien von {mergedDeviceLabel} gehören danach zum gewählten Gerät und bekommen dessen Uhr.{" "}
          {mergedDeviceLabel} selbst verschwindet.
        </Trans>
      }
      legend={t({ comment: "Merging devices: name of the group of choices", message: "Zielgerät" })}
      choices={props.sessionView.allDevices
        .filter((targetDevice) => targetDevice.id !== mergedDeviceId)
        .map((targetDevice) => ({ value: targetDevice.id, label: targetDevice.label }))}
      confirmLabel={<Trans comment="Button that puts the device's files under the chosen device">Zusammenlegen</Trans>}
      missingChoiceText={<Trans>Wähl das Gerät, zu dem die Dateien gehören sollen.</Trans>}
      error={sessionChangeMutation.error}
      onChoose={(targetDeviceId) =>
        sessionChangeMutation.mutate((platform) => platform.mergeDevices(mergedDeviceId, targetDeviceId), {
          onSuccess: closeDialog,
        })
      }
    />
  );
}
