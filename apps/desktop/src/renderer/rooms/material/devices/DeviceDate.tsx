/**
 * The dialog “Datum der Geräteuhr war falsch” of a device: for a clock that stood on a wrong day, as after a battery
 * change or when it was never set.
 */
import { addDays, countDaysBetween, toPlainDateString } from "@feldspur/core/time";
import { plural } from "@lingui/core/macro";
import { Trans, useLingui } from "@lingui/react/macro";
import { useId, useState, type FormEvent } from "react";
import type { DeviceView, SessionView } from "../../../../shared/api/index.ts";
import { ErrorNote } from "../../../errors/index.ts";
import { formatDate } from "../../../i18n/index.ts";
import { Button, Dialog, Field, LinkButton, TextInput } from "../../../ui/index.ts";
import { useSessionChangeMutation } from "../../../files/index.ts";
import styles from "./DeviceDate.module.css";

/**
 * The dialog “Datum der Geräteuhr war falsch”: says on which day the device's clock puts its first file and asks for
 * the right one. “Berichtigen” moves all files of the device by the days between the two as one undo step and
 * closes; the times of day stay, and so does the clock's offset. The day the clock showed takes the correction back.
 * The caller holds `open` and offers the dialog only for a device with a file that has a time.
 */
export function DeviceDate(props: {
  device: DeviceView;
  sessionView: SessionView;
  open: boolean;
  onClose: () => void;
}) {
  const { t } = useLingui();
  const formId = useId();
  const deviceLabel = props.device.label;
  const clockPlainDateString = findPlainDateStringShownByClock(props.device, props.sessionView);
  return (
    <Dialog
      className={styles.deviceDate}
      open={props.open}
      onClose={props.onClose}
      title={t({
        comment: "Heading of the dialog that corrects the day of a device's clock",
        message: "Datum der Geräteuhr war falsch",
      })}
      description={
        <Trans comment="Wrong date of a device's clock: sentence below the heading; {deviceLabel}: the device's name">
          Stand die Uhr von {deviceLabel} auf einem falschen Tag, etwa nach einem Batteriewechsel, trag hier den
          richtigen ein. Die Uhrzeiten bleiben, wie sie sind.
        </Trans>
      }
      actions={
        <>
          <Button onClick={props.onClose}>
            <Trans comment="Button that leaves a dialog without doing anything">Abbrechen</Trans>
          </Button>
          <Button variant="primary" type="submit" form={formId}>
            <Trans comment="Button that moves a device's files to the right day">Berichtigen</Trans>
          </Button>
        </>
      }
    >
      {props.open && clockPlainDateString && (
        <DateCorrectionForm
          id={formId}
          clockPlainDateString={clockPlainDateString}
          device={props.device}
          sessionView={props.sessionView}
          onDone={props.onClose}
        />
      )}
    </Dialog>
  );
}

/**
 * The day the device's clock showed for its earliest file, before any correction of the day: what the dialog starts
 * from.
 *
 * @returns The calendar day (“2020-01-01”), or `null` if none of the device's files has a time.
 */
export function findPlainDateStringShownByClock(device: DeviceView, sessionView: SessionView): string | null {
  const sourceStartPlainDateTimeMsList = sessionView.sources.flatMap((source) =>
    source.deviceId === device.id && source.startPlainDateTimeMs !== null ? [source.startPlainDateTimeMs] : [],
  );
  if (sourceStartPlainDateTimeMsList.length === 0) return null;
  return toPlainDateString(addDays(Math.min(...sourceStartPlainDateTimeMsList), -device.dateShiftDays));
}

/** The dialog's form, made anew each time it opens, so it starts from the device as it is now. */
function DateCorrectionForm(props: {
  id: string;
  clockPlainDateString: string;
  device: DeviceView;
  sessionView: SessionView;
  onDone: () => void;
}) {
  const { t } = useLingui();
  const { device, clockPlainDateString } = props;
  const { session } = props.sessionView;
  const sessionChangeMutation = useSessionChangeMutation(session.id);
  // A clock that was corrected before starts on the day it was moved to, an untouched one on the session's day; while
  // that is not known yet, on the day the clock itself shows.
  const initialPlainDateString = device.dateShiftDays
    ? Temporal.PlainDate.from(clockPlainDateString).add({ days: device.dateShiftDays }).toString()
    : session.isDateUnknown
      ? clockPlainDateString
      : session.date;
  const [correctPlainDateString, setCorrectPlainDateString] = useState(initialPlainDateString);
  const correctionDays = countDaysBetween(clockPlainDateString, correctPlainDateString);
  const submitForm = (event: FormEvent) => {
    event.preventDefault();
    if (correctionDays === null || sessionChangeMutation.isPending) return;
    if (correctionDays === device.dateShiftDays) return props.onDone();
    sessionChangeMutation.mutate((platform) => platform.setDeviceDateShift(device.id, correctionDays), {
      onSuccess: props.onDone,
    });
  };
  const correctionText = useCorrectionText(correctionDays ?? 0, device.sourceCount);
  return (
    <form id={props.id} onSubmit={submitForm}>
      <ClockDateSentence clockPlainDateString={clockPlainDateString} />
      <Field
        label={t({ comment: "Wrong date of a device's clock: label of the date field", message: "Richtiger Tag" })}
        hint={correctionDays === null ? undefined : correctionText}
      >
        <TextInput
          data-autofocus
          type="date"
          required
          value={correctPlainDateString}
          onChange={(event) => setCorrectPlainDateString(event.target.value)}
        />
      </Field>
      {device.dateShiftDays !== 0 && correctPlainDateString !== clockPlainDateString && (
        <p>
          <LinkButton onClick={() => setCorrectPlainDateString(clockPlainDateString)}>
            <Trans comment="Link in the dialog for a wrong date: puts the day the device's clock showed into the field">
              Wieder das Datum der Geräteuhr nehmen
            </Trans>
          </LinkButton>
        </p>
      )}
      {sessionChangeMutation.error && <ErrorNote error={sessionChangeMutation.error} />}
    </form>
  );
}

/** The day on which the first file begins by the device's own clock, as the clock has it. */
function ClockDateSentence({ clockPlainDateString }: { clockPlainDateString: string }) {
  const { i18n } = useLingui();
  const clockDateText = formatDate(clockPlainDateString, i18n.locale);
  return (
    <p>
      <Trans comment="Wrong date of a device's clock; {clockDateText}: the day its clock shows for the earliest file">
        Nach der Geräteuhr beginnt die erste Datei am{" "}
        <strong>
          <time dateTime={clockPlainDateString}>{clockDateText}</time>
        </strong>
        .
      </Trans>
    </p>
  );
}

/**
 * What “Berichtigen” will do, for below the date field: how far the files move, or that nothing moves.
 *
 * @param correctionDays Whole days from the day the clock showed to the chosen one.
 * @param fileCount How many files the device has.
 */
function useCorrectionText(correctionDays: number, fileCount: number): string {
  const { t } = useLingui();
  const dayCount = Math.abs(correctionDays);
  if (correctionDays === 0) {
    return t({
      comment: "Wrong date of a device's clock: the chosen day is the one the clock shows",
      message: "So zeigt es die Geräteuhr, nichts wird verschoben.",
    });
  }
  return correctionDays > 0
    ? t({
        comment:
          "Wrong date of a device's clock; {fileCount}: files of the device; {dayCount}: days they move to a later day",
        message: `${plural(fileCount, { one: "Eine Datei des Geräts rückt", other: "Alle # Dateien des Geräts rücken" })} um ${plural(dayCount, { one: "einen Tag", other: "# Tage" })} nach vorn.`,
      })
    : t({
        comment:
          "Wrong date of a device's clock; {fileCount}: files of the device; {dayCount}: days they move to an earlier day",
        message: `${plural(fileCount, { one: "Eine Datei des Geräts rückt", other: "Alle # Dateien des Geräts rücken" })} um ${plural(dayCount, { one: "einen Tag", other: "# Tage" })} zurück.`,
      });
}
