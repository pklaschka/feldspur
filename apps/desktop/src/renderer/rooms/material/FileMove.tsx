/**
 * The dialog “Anderes Gerät” of a file: puts the file under another device of the session, or under a new one.
 */
import { Trans, useLingui } from "@lingui/react/macro";
import { useId, useState, type FormEvent } from "react";
import type { SessionView, SourceRow } from "../../../shared/api.ts";
import { ErrorNote } from "../../errors/index.ts";
import { Button, Dialog, Field, RadioGroup, TextInput } from "../../ui/index.ts";
import { useSessionChange } from "./useSessionChange.ts";
import styles from "./FileMove.module.css";

/** The choice “a new device”; no device has this id. */
const NEW = "";

/**
 * The dialog “Anderes Gerät”: a choice among the other devices of the session and “Neues Gerät”, which asks for a
 * name. “Verschieben” moves the file as one undo step and closes; the file then gets the clock of its new device. A
 * device left without files disappears. Open while `row` is given; the choice starts fresh every time.
 *
 * @param props.row The file to move; `undefined` keeps the dialog closed.
 */
export function FileMove(props: { row: SourceRow | undefined; view: SessionView; onClose: () => void }) {
  const { t } = useLingui();
  const formId = useId();
  const label = props.row?.label ?? "";
  return (
    <Dialog
      open={props.row !== undefined}
      onClose={props.onClose}
      title={t({ comment: "Heading of the dialog that puts a file under another device", message: "Anderes Gerät" })}
      description={
        <Trans comment="Moving a file: sentence below the heading; {label}: the file's short label">
          {label} gehört danach zum gewählten Gerät und bekommt dessen Uhr.
        </Trans>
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
      {props.row && <Target id={formId} row={props.row} view={props.view} onDone={props.onClose} />}
    </Dialog>
  );
}

/** The dialog's form, made anew each time it opens, so nothing is chosen at first. */
function Target(props: { id: string; row: SourceRow; view: SessionView; onDone: () => void }) {
  const { t } = useLingui();
  const change = useSessionChange(props.view.session.id);
  const [target, setTarget] = useState<string | null>(null);
  const [name, setName] = useState("");
  const [checked, setChecked] = useState(false);
  const { id, deviceId } = props.row;
  const incomplete = target === null || (target === NEW && !name.trim());
  const submit = (event: FormEvent) => {
    event.preventDefault();
    setChecked(true);
    if (incomplete || change.isPending) return;
    const to = target === NEW ? { newLabel: name.trim() } : target;
    change.mutate((platform) => platform.moveSource(id, to), { onSuccess: props.onDone });
  };
  const fresh = {
    value: NEW,
    label: t({ comment: "Moving a file: the choice that creates a device for it", message: "Neues Gerät" }),
  };
  return (
    <form id={props.id} noValidate className={styles.fileMove} onSubmit={submit}>
      <RadioGroup
        legend={t({ comment: "Moving a file: name of the group of choices", message: "Zielgerät" })}
        value={target}
        onChange={setTarget}
        options={[
          ...props.view.allDevices
            .filter((device) => device.id !== deviceId)
            .map((device) => ({ value: device.id, label: device.label })),
          fresh,
        ]}
      />
      {target === NEW && (
        <Field
          label={t({
            comment: "Moving a file: label of the field for the new device's name",
            message: "Name des Geräts",
          })}
          error={checked && !name.trim() && <Trans>Gib dem neuen Gerät einen Namen.</Trans>}
        >
          <TextInput autoFocus autoComplete="off" value={name} onChange={(event) => setName(event.target.value)} />
        </Field>
      )}
      {checked && target === null && (
        <p role="alert" className={styles.missing}>
          <Trans>Wähl das Gerät, zu dem die Datei gehören soll.</Trans>
        </p>
      )}
      {change.error && <ErrorNote error={change.error} />}
    </form>
  );
}
