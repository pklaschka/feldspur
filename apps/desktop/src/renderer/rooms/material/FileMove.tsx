/**
 * The dialog “Anderes Gerät”: puts a file, or the chosen files, under another device of the session or a new one.
 */
import { Plural, Trans, useLingui } from "@lingui/react/macro";
import { useId, useState, type FormEvent } from "react";
import type { SessionView, SourceRow } from "../../../shared/api.ts";
import { ErrorNote } from "../../errors/index.ts";
import { Button, Dialog, Field, RadioGroup, TextInput } from "../../ui/index.ts";
import { useSessionChangeMutation } from "./useSessionChangeMutation.ts";
import styles from "./FileMove.module.css";

/** The choice “a new device”; no device has this id. */
const NEW_DEVICE = "";

/**
 * The dialog “Anderes Gerät”: a choice among the devices of the session and “Neues Gerät”, which asks for a name.
 * “Verschieben” moves the files as one undo step and closes; they then get the clock of their new device. A device
 * left without files disappears. Open while `rows` names files; the choice starts fresh every time.
 *
 * @param props.rows The files to move, one or several; an empty list keeps the dialog closed.
 * @param props.startOnNewDevice Start on “Neues Gerät”, with the field for its name.
 */
export function FileMove(props: {
  rows: readonly SourceRow[];
  startOnNewDevice?: boolean;
  view: SessionView;
  onClose: () => void;
}) {
  const { t } = useLingui();
  const formId = useId();
  const { rows } = props;
  const fileLabel = rows[0]?.label ?? "";
  const fileCount = rows.length;
  return (
    <Dialog
      open={fileCount > 0}
      onClose={props.onClose}
      title={t({ comment: "Heading of the dialog that puts a file under another device", message: "Anderes Gerät" })}
      description={
        fileCount === 1 ? (
          <Trans comment="Moving a file: sentence below the heading; {fileLabel}: the file's short label">
            {fileLabel} gehört danach zum gewählten Gerät und bekommt dessen Uhr.
          </Trans>
        ) : (
          <Plural
            comment="Moving several files: sentence below the heading; #: how many"
            value={fileCount}
            one="# Datei gehört danach zum gewählten Gerät und bekommt dessen Uhr."
            other="# Dateien gehören danach zum gewählten Gerät und bekommen dessen Uhr."
          />
        )
      }
      actions={
        <>
          <Button onClick={props.onClose}>
            <Trans comment="Button that leaves a dialog without doing anything">Abbrechen</Trans>
          </Button>
          <Button variant="primary" type="submit" form={formId}>
            <Trans comment="Button that puts the file under the chosen device">Verschieben</Trans>
          </Button>
        </>
      }
    >
      {fileCount > 0 && (
        <DeviceChoiceForm
          id={formId}
          rows={rows}
          startOnNewDevice={props.startOnNewDevice}
          view={props.view}
          onDone={props.onClose}
        />
      )}
    </Dialog>
  );
}

/**
 * The dialog's form: which device the files go to, and the name of a new one. Made anew each time the dialog opens,
 * so nothing is chosen at first.
 */
function DeviceChoiceForm(props: {
  id: string;
  rows: readonly SourceRow[];
  startOnNewDevice?: boolean;
  view: SessionView;
  onDone: () => void;
}) {
  const { t } = useLingui();
  const sessionChangeMutation = useSessionChangeMutation(props.view.session.id);
  const [chosenDeviceId, setChosenDeviceId] = useState<string | null>(props.startOnNewDevice ? NEW_DEVICE : null);
  const [newDeviceName, setNewDeviceName] = useState("");
  // Messages about missing choices appear only once “Verschieben” was pressed.
  const [submitTried, setSubmitTried] = useState(false);
  const sourceIds = props.rows.map((row) => row.id);
  // A device that already holds every chosen file is no place to move them to.
  const sharedDeviceId = props.rows.every((row) => row.deviceId === props.rows[0]!.deviceId)
    ? props.rows[0]!.deviceId
    : null;
  const isIncomplete = chosenDeviceId === null || (chosenDeviceId === NEW_DEVICE && !newDeviceName.trim());
  const submit = (event: FormEvent) => {
    event.preventDefault();
    setSubmitTried(true);
    if (isIncomplete || sessionChangeMutation.isPending) return;
    const target = chosenDeviceId === NEW_DEVICE ? { newLabel: newDeviceName.trim() } : chosenDeviceId;
    sessionChangeMutation.mutate((platform) => platform.moveSources(sourceIds, target), { onSuccess: props.onDone });
  };
  const newDeviceOption = {
    value: NEW_DEVICE,
    label: t({ comment: "Moving a file: the choice that creates a device for it", message: "Neues Gerät" }),
  };
  return (
    <form id={props.id} noValidate className={styles.fileMove} onSubmit={submit}>
      <RadioGroup
        legend={t({ comment: "Moving a file: name of the group of choices", message: "Zielgerät" })}
        value={chosenDeviceId}
        onChange={setChosenDeviceId}
        options={[
          ...props.view.allDevices
            .filter((device) => device.id !== sharedDeviceId)
            .map((device) => ({ value: device.id, label: device.label })),
          newDeviceOption,
        ]}
      />
      {chosenDeviceId === NEW_DEVICE && (
        <NewDeviceNameField value={newDeviceName} onChange={setNewDeviceName} showMissing={submitTried} />
      )}
      {submitTried && chosenDeviceId === null && (
        <p role="alert" className={styles.missing}>
          <Trans>Wähl das Zielgerät.</Trans>
        </p>
      )}
      {sessionChangeMutation.error && <ErrorNote error={sessionChangeMutation.error} />}
    </form>
  );
}

/**
 * The field for the name of a new device.
 *
 * @param props.showMissing Say that the name is missing, once “Verschieben” was pressed.
 */
function NewDeviceNameField(props: { value: string; onChange: (name: string) => void; showMissing: boolean }) {
  const { t } = useLingui();
  return (
    <Field
      label={t({ comment: "Moving a file: label of the field for the new device's name", message: "Name des Geräts" })}
      error={props.showMissing && !props.value.trim() && <Trans>Gib dem neuen Gerät einen Namen.</Trans>}
    >
      <TextInput
        // eslint-disable-next-line jsx-a11y/no-autofocus -- the field appears because the person chose a new device
        autoFocus
        autoComplete="off"
        value={props.value}
        onChange={(event) => props.onChange(event.target.value)}
      />
    </Field>
  );
}
