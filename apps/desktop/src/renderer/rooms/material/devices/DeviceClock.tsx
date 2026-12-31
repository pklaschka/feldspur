/**
 * The dialog “Zeitzone der Geräteuhr” of a device: the zone its clock was set to, for files that carry a timestamp
 * marked as UTC whether that mark is to be believed, and for recordings whether their timestamp means the start or
 * the end.
 */
import { Trans, useLingui } from "@lingui/react/macro";
import { useId, useState, type FormEvent } from "react";
import type { StampMeaning } from "@feldspur/core/model";
import type { DeviceView, SessionView } from "../../../../shared/api/index.ts";
import { ErrorNote } from "../../../errors/index.ts";
import { getTimeZones, formatZoneName } from "../../../i18n/index.ts";
import { Button, Dialog, Field, RadioGroup, Select } from "../../../ui/index.ts";
import type { Platform } from "../../../platform/index.ts";
import { useSessionChangeMutation } from "../../../files/index.ts";
import styles from "./DeviceClock.module.css";

/** The choice “as the session”; no time zone has this name. */
const AS_SESSION_TIME_ZONE = "";

/**
 * The dialog “Zeitzone der Geräteuhr”: the zone the device's clock was set to (by default the session's); only for a
 * device whose files carry timestamps marked as UTC, whether these are converted to local time or read as they
 * stand; and only for a device with recordings that carry a creation time, whether that time means the start of a
 * recording or its end (found out when collecting, settled here for good, also for what is collected later).
 * “Übernehmen” saves what changed, each setting as its own undo step, and closes. The caller holds `open`.
 *
 * @param props.session The session of the device: its zone is the default, its day decides the offsets shown.
 */
export function DeviceClock(props: {
  device: DeviceView;
  session: SessionView["session"];
  open: boolean;
  onClose: () => void;
}) {
  const { t } = useLingui();
  const formId = useId();
  const deviceLabel = props.device.label;
  return (
    <Dialog
      className={styles.deviceClock}
      open={props.open}
      onClose={props.onClose}
      title={t({
        comment: "Heading of the dialog for the time zone of a device's clock",
        message: "Zeitzone der Geräteuhr",
      })}
      description={
        <Trans comment="Time zone of a device: sentence below the heading; {deviceLabel}: the device's name">
          Lief die Uhr von {deviceLabel} in einer anderen Zeitzone als der Einsatz, stell sie hier ein. Feldspur rechnet
          ihre Uhrzeiten dann um.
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
      {props.open && (
        <DeviceClockForm id={formId} device={props.device} session={props.session} onDone={props.onClose} />
      )}
    </Dialog>
  );
}

/** The dialog's form, made anew each time it opens, so it starts from the device as it is now. */
function DeviceClockForm(props: {
  id: string;
  device: DeviceView;
  session: SessionView["session"];
  onDone: () => void;
}) {
  const { device, session } = props;
  const sessionChangeMutation = useSessionChangeMutation(session.id);
  const [timeZone, setTimeZone] = useState(device.timeZone ?? AS_SESSION_TIME_ZONE);
  const [stampsAreUTC, setStampsAreUTC] = useState(device.timestampsAreUTC);
  const [stampMeaning, setStampMeaning] = useState(device.stampMeaning);
  const submitForm = (event: FormEvent) => {
    event.preventDefault();
    if (sessionChangeMutation.isPending) return;
    const deviceClockCalls: ((platform: Platform) => Promise<SessionView>)[] = [];
    if (timeZone !== (device.timeZone ?? AS_SESSION_TIME_ZONE))
      deviceClockCalls.push((platform) => platform.setDeviceTimeZone(device.id, timeZone || null));
    if (stampsAreUTC !== device.timestampsAreUTC)
      deviceClockCalls.push((platform) => platform.setDeviceUTC(device.id, stampsAreUTC));
    if (stampMeaning !== device.stampMeaning)
      deviceClockCalls.push((platform) => platform.setDeviceStampMeaning(device.id, stampMeaning));
    if (deviceClockCalls.length === 0) return props.onDone();
    sessionChangeMutation.mutate(
      async (platform) => {
        // One after the other: each reply is the whole view, and the last one has to hold every change.
        let sessionView: SessionView | undefined;
        for (const deviceClockCall of deviceClockCalls) sessionView = await deviceClockCall(platform);
        return sessionView!;
      },
      { onSuccess: props.onDone },
    );
  };
  return (
    <form id={props.id} onSubmit={submitForm}>
      <TimeZoneSelect timeZone={timeZone} deviceTimeZone={device.timeZone} session={session} onChange={setTimeZone} />
      {device.hasUTCStamps && <UTCChoice stampsAreUTC={stampsAreUTC} onChange={setStampsAreUTC} />}
      {device.detectedStampMeaning && (
        <StampMeaningChoice
          chosenStampMeaning={stampMeaning}
          detectedStampMeaning={device.detectedStampMeaning}
          onChange={setStampMeaning}
        />
      )}
      {sessionChangeMutation.error && <ErrorNote error={sessionChangeMutation.error} />}
    </form>
  );
}

/**
 * The choice of the device's time zone: “as the session” first, then every zone the system knows, each with its offset
 * on the session's day.
 *
 * @param props.deviceTimeZone The zone the device has now (`null`: as the session); the list holds it even when the
 *   system does not know it.
 */
function TimeZoneSelect(props: {
  timeZone: string;
  deviceTimeZone: string | null;
  session: SessionView["session"];
  onChange: (timeZone: string) => void;
}) {
  const { t } = useLingui();
  const { session } = props;
  const sessionTimeZoneName = formatZoneName(session.timeZone, session.date);
  return (
    <Field label={t({ comment: "Time zone of a device: label of the choice of zone", message: "Zeitzone" })}>
      <Select data-autofocus value={props.timeZone} onChange={(event) => props.onChange(event.target.value)}>
        <option value={AS_SESSION_TIME_ZONE}>
          {t({
            comment:
              "Time zone of a device: the default choice; {sessionTimeZoneName}: the session's zone with its offset",
            message: `Wie der Einsatz (${sessionTimeZoneName})`,
          })}
        </option>
        {getTimeZones(props.deviceTimeZone ?? session.timeZone).map((timeZoneId) => (
          <option key={timeZoneId} value={timeZoneId}>
            {formatZoneName(timeZoneId, session.date)}
          </option>
        ))}
      </Select>
    </Field>
  );
}

/** For files whose timestamp is marked as UTC: whether the mark is believed or the device wrote local time under it. */
function UTCChoice(props: { stampsAreUTC: boolean; onChange: (stampsAreUTC: boolean) => void }) {
  const { t } = useLingui();
  return (
    <RadioGroup
      legend={t({
        comment: "Time zone of a device: name of the choice for timestamps that are marked as UTC",
        message: "Zeitstempel in UTC (Metadaten, Dateiname)",
      })}
      value={props.stampsAreUTC ? "utc" : "local"}
      onChange={(chosenZoneMeaning) => props.onChange(chosenZoneMeaning === "utc")}
      choices={[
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

/**
 * For recordings: whether the creation time in the file means the start of the recording or its end. “Automatisch”
 * says what collecting made of it.
 *
 * @param props.chosenStampMeaning What is chosen in the dialog right now.
 * @param props.detectedStampMeaning How Feldspur reads the device's recordings right now.
 */
function StampMeaningChoice(props: {
  chosenStampMeaning: StampMeaning;
  detectedStampMeaning: Exclude<StampMeaning, "auto">;
  onChange: (stampMeaning: StampMeaning) => void;
}) {
  const { t } = useLingui();
  const detectedText =
    props.detectedStampMeaning === "end"
      ? t({ comment: "Below the choice “Automatisch”: what was found for this device", message: "erkannt: das Ende" })
      : t({
          comment: "Below the choice “Automatisch”: what was found for this device",
          message: "erkannt: den Anfang",
        });
  return (
    <RadioGroup
      legend={t({
        comment: "Clock of a device: name of the choice of what the creation time of its recordings means",
        message: "Zeitstempel der Aufnahmen meinen",
      })}
      value={props.chosenStampMeaning}
      onChange={(chosenStampMeaning) => props.onChange(chosenStampMeaning as StampMeaning)}
      choices={[
        {
          value: "auto",
          label: t({ comment: "What a recording's timestamp means: let Feldspur find out", message: "Automatisch" }),
          description: props.chosenStampMeaning === "auto" ? detectedText : undefined,
        },
        {
          value: "start",
          label: t({ comment: "What a recording's timestamp means", message: "Immer den Anfang der Aufnahme" }),
        },
        {
          value: "end",
          label: t({ comment: "What a recording's timestamp means", message: "Immer das Ende der Aufnahme" }),
          description: t({
            comment: "Below the choice “Immer das Ende der Aufnahme”",
            message: "Manche Handys und Kameras schreiben die Zeit erst, wenn sie die Datei abschließen.",
          }),
        },
      ]}
    />
  );
}
