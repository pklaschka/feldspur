/**
 * The dialog “Zeitzone der Geräteuhr” of a device: the zone its clock was set to and, for files that carry a
 * timestamp marked as UTC, whether that mark is to be believed.
 */
import { Trans, useLingui } from "@lingui/react/macro";
import { useId, useState, type FormEvent } from "react";
import type { DeviceRow, SessionView } from "../../../shared/api.ts";
import { ErrorNote } from "../../errors/index.ts";
import { timeZones, zoneName } from "../../i18n/index.ts";
import { Button, Dialog, Field, RadioGroup, Select } from "../../ui/index.ts";
import { useSessionChange } from "./useSessionChange.ts";
import styles from "./DeviceClock.module.css";

/** The choice “as the session”; no time zone has this name. */
const AS_SESSION = "";

/**
 * The dialog “Zeitzone der Geräteuhr”: the zone the device's clock was set to (by default the session's), and, only
 * for a device whose files carry timestamps marked as UTC, whether these are converted to local time or read as they
 * stand. “Übernehmen” saves what changed, each setting as its own undo step, and closes. The caller holds `open`.
 *
 * @param props.session The session of the device: its zone is the default, its day decides the offsets shown.
 */
export function DeviceClock(props: {
  device: DeviceRow;
  session: SessionView["session"];
  open: boolean;
  onClose: () => void;
}) {
  const { t } = useLingui();
  const formId = useId();
  const { label } = props.device;
  return (
    <Dialog
      open={props.open}
      onClose={props.onClose}
      title={t({
        comment: "Heading of the dialog for the time zone of a device's clock",
        message: "Zeitzone der Geräteuhr",
      })}
      description={
        <Trans comment="Time zone of a device: sentence below the heading; {label}: the device's name">
          Lief die Uhr von {label} in einer anderen Zeitzone als der Einsatz, stell sie hier ein. Feldspur rechnet ihre
          Uhrzeiten dann um.
        </Trans>
      }
      actions={
        <>
          <Button onClick={props.onClose}>
            <Trans comment="Button that leaves a dialog without doing anything">Abbrechen</Trans>
          </Button>
          <Button variant="primary" type="submit" form={formId}>
            <Trans comment="Button that saves the settings of a device's clock">Übernehmen</Trans>
          </Button>
        </>
      }
    >
      {props.open && <Settings id={formId} device={props.device} session={props.session} onDone={props.onClose} />}
    </Dialog>
  );
}

/** The dialog's form, made anew each time it opens, so it starts from the device as it is now. */
function Settings(props: { id: string; device: DeviceRow; session: SessionView["session"]; onDone: () => void }) {
  const { t } = useLingui();
  const { device, session } = props;
  const change = useSessionChange(session.id);
  const [zone, setZone] = useState(device.timeZone ?? AS_SESSION);
  const [utc, setUtc] = useState(device.timestampsAreUtc);
  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (change.isPending) return;
    const newZone = zone !== (device.timeZone ?? AS_SESSION);
    const newUtc = utc !== device.timestampsAreUtc;
    if (!newZone && !newUtc) return props.onDone();
    change.mutate(
      async (platform) => {
        const view = newZone ? await platform.setDeviceTimeZone(device.id, zone || null) : null;
        return newUtc ? platform.setDeviceUtc(device.id, utc) : view!;
      },
      { onSuccess: props.onDone },
    );
  };
  const sessionZone = zoneName(session.timeZone, session.date);
  return (
    <form id={props.id} className={styles.deviceClock} onSubmit={submit}>
      <Field label={t({ comment: "Time zone of a device: label of the choice of zone", message: "Zeitzone" })}>
        <Select data-autofocus value={zone} onChange={(event) => setZone(event.target.value)}>
          <option value={AS_SESSION}>
            {t({
              comment: "Time zone of a device: the default choice; {sessionZone}: the session's zone with its offset",
              message: `Wie der Einsatz (${sessionZone})`,
            })}
          </option>
          {timeZones(device.timeZone ?? session.timeZone).map((name) => (
            <option key={name} value={name}>
              {zoneName(name, session.date)}
            </option>
          ))}
        </Select>
      </Field>
      {device.hasUtcStamps && <UtcChoice utc={utc} onChange={setUtc} />}
      {change.error && <ErrorNote error={change.error} />}
    </form>
  );
}

/** For files whose timestamp is marked as UTC: whether the mark is believed or the device wrote local time under it. */
function UtcChoice(props: { utc: boolean; onChange: (utc: boolean) => void }) {
  const { t } = useLingui();
  return (
    <RadioGroup
      legend={t({
        comment: "Time zone of a device: name of the choice for timestamps that are marked as UTC",
        message: "Zeitstempel in UTC (Metadaten, Dateiname)",
      })}
      value={props.utc ? "utc" : "local"}
      onChange={(value) => props.onChange(value === "utc")}
      options={[
        {
          value: "utc",
          label: t({
            comment: "Timestamps marked as UTC: believe the mark",
            message: "Sind UTC, in Ortszeit umrechnen",
          }),
        },
        {
          value: "local",
          label: t({
            comment: "Timestamps marked as UTC: the device wrote local time under that mark",
            message: "Sind Ortszeit, so lesen, wie sie dastehen",
          }),
        },
      ]}
    />
  );
}
