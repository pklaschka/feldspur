/**
 * The dialog “Person zuordnen” of a device: who of the project's researchers carried it. The researchers themselves
 * are entered under “Projekt und Datensatz”.
 */
import { Trans, useLingui } from "@lingui/react/macro";
import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { useId, useState, type FormEvent } from "react";
import type { DeviceView } from "../../../../shared/api/index.ts";
import { ErrorNote } from "../../../errors/index.ts";
import { getResearchersQuery, usePlatform } from "../../../platform/index.ts";
import { Button, Dialog, RadioGroup } from "../../../ui/index.ts";
import { useSessionChangeMutation } from "../../../files/index.ts";
import styles from "./DevicePerson.module.css";

/** The choice that names nobody; no researcher has this id. */
const NOBODY_CHOICE = "";

/**
 * The dialog “Person zuordnen”: a choice among the project's researchers, or nobody, for the device named in its
 * heading. “Zuordnen” saves as one undo step and closes. In a project without researchers it says where they are
 * entered instead. The caller holds `open`.
 */
export function DevicePerson(props: { device: DeviceView; sessionId: string; open: boolean; onClose: () => void }) {
  const { t } = useLingui();
  const formId = useId();
  const deviceLabel = props.device.label;
  return (
    <Dialog
      className={styles.devicePerson}
      open={props.open}
      onClose={props.onClose}
      title={t({ comment: "Heading of the dialog that names who carried a device", message: "Person zuordnen" })}
      description={
        <Trans comment="Person of a device: question below the heading; {deviceLabel}: the device's name">
          Wer hat {deviceLabel} geführt?
        </Trans>
      }
      actions={
        <>
          <Button onClick={props.onClose}>
            <Trans comment="Button that leaves a dialog without doing anything">Abbrechen</Trans>
          </Button>
          <Button variant="primary" type="submit" form={formId}>
            <Trans comment="Button that saves who carried the device">Zuordnen</Trans>
          </Button>
        </>
      }
    >
      {props.open && (
        <DevicePersonForm id={formId} device={props.device} sessionId={props.sessionId} onDone={props.onClose} />
      )}
    </Dialog>
  );
}

/** The dialog's form, made anew each time it opens, so it starts from who carries the device now. */
function DevicePersonForm(props: { id: string; device: DeviceView; sessionId: string; onDone: () => void }) {
  const { t } = useLingui();
  const { data: researchers, error } = useQuery(getResearchersQuery(usePlatform()));
  const sessionChangeMutation = useSessionChangeMutation(props.sessionId);
  const [chosenResearcherId, setChosenResearcherId] = useState(props.device.personId ?? NOBODY_CHOICE);
  const submitForm = (event: FormEvent) => {
    event.preventDefault();
    if (sessionChangeMutation.isPending) return;
    const deviceId = props.device.id;
    sessionChangeMutation.mutate((platform) => platform.setDevicePerson(deviceId, chosenResearcherId || null), {
      onSuccess: props.onDone,
    });
  };
  const nobodyOption = {
    value: NOBODY_CHOICE,
    label: t({ comment: "Person of a device: the choice that names nobody", message: "Niemand" }),
  };
  return (
    <form id={props.id} onSubmit={submitForm}>
      {researchers && (
        <RadioGroup
          legend={t({ comment: "Person of a device: name of the group of choices", message: "Forschende" })}
          value={chosenResearcherId}
          onChange={setChosenResearcherId}
          choices={[
            ...researchers.map(({ id, name, short }) => ({ value: id, label: name, description: short })),
            nobodyOption,
          ]}
        />
      )}
      <p className={styles.researchersLink}>
        {researchers?.length === 0 && <Trans>In diesem Projekt ist noch niemand eingetragen.</Trans>}{" "}
        <Link to="/project/researchers">
          <Trans comment="Link in the dialog that names who carried a device; leads to the list of researchers">
            Forschende eintragen und bearbeiten
          </Trans>
        </Link>
      </p>
      {(error ?? sessionChangeMutation.error) && <ErrorNote error={(error ?? sessionChangeMutation.error)!} />}
    </form>
  );
}
