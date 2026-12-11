/**
 * The dialog “Mit anderem Gerät zusammenlegen”: puts all files of a device under another device of the session.
 */
import { Trans, useLingui } from "@lingui/react/macro";
import { useId, useState, type FormEvent } from "react";
import type { DeviceRow, SessionView } from "../../../shared/api.ts";
import { ErrorNote } from "../../errors/index.ts";
import { Button, Dialog, RadioGroup } from "../../ui/index.ts";
import { useDeviceChange } from "./useDeviceChange.ts";
import styles from "./DeviceMerge.module.css";

/**
 * The dialog “Mit anderem Gerät zusammenlegen”: a choice among the other devices of the session. “Zusammenlegen”
 * moves all files of `device` to the chosen one, whose clock then applies to them, and `device` is gone; the step is
 * undone with the message that follows it. The caller holds `open`.
 */
export function DeviceMerge(props: { device: DeviceRow; view: SessionView; open: boolean; onClose: () => void }) {
  const { t } = useLingui();
  const formId = useId();
  const { label } = props.device;
  return (
    <Dialog
      open={props.open}
      onClose={props.onClose}
      title={t({
        comment: "Heading of the dialog that puts a device's files under another device",
        message: "Mit anderem Gerät zusammenlegen",
      })}
      description={
        <Trans comment="Merging devices: sentence below the heading; {label}: the device that goes">
          Alle Dateien von {label} gehören danach zum gewählten Gerät und bekommen dessen Uhr. {label} selbst
          verschwindet.
        </Trans>
      }
      actions={
        <>
          <Button onClick={props.onClose}>
            <Trans comment="Button that leaves a dialog without doing anything">Abbrechen</Trans>
          </Button>
          <Button variant="primary" type="submit" form={formId}>
            <Trans comment="Button that puts the device's files under the chosen device">Zusammenlegen</Trans>
          </Button>
        </>
      }
    >
      {props.open && <Choice id={formId} device={props.device} view={props.view} onDone={props.onClose} />}
    </Dialog>
  );
}

/** The dialog's form, made anew each time it opens, so nothing is chosen at first. */
function Choice(props: { id: string; device: DeviceRow; view: SessionView; onDone: () => void }) {
  const { t } = useLingui();
  const change = useDeviceChange(props.view.session.id);
  const [into, setInto] = useState<string | null>(null);
  const [checked, setChecked] = useState(false);
  const from = props.device.id;
  const submit = (event: FormEvent) => {
    event.preventDefault();
    setChecked(true);
    if (!into || change.isPending) return;
    change.mutate((platform) => platform.mergeDevices(from, into), { onSuccess: props.onDone });
  };
  return (
    <form id={props.id} className={styles.deviceMerge} onSubmit={submit}>
      <RadioGroup
        legend={t({ comment: "Merging devices: name of the group of choices", message: "Zielgerät" })}
        value={into}
        onChange={setInto}
        options={props.view.allDevices
          .filter((other) => other.id !== from)
          .map((other) => ({ value: other.id, label: other.label }))}
      />
      {checked && !into && (
        <p role="alert" className={styles.missing}>
          <Trans>Wähl das Gerät, zu dem die Dateien gehören sollen.</Trans>
        </p>
      )}
      {change.error && <ErrorNote error={change.error} />}
    </form>
  );
}
