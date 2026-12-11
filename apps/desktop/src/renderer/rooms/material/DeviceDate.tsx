/**
 * The dialog “Datum der Geräteuhr war falsch” of a device: for a clock that stood on a wrong day, as after a battery
 * change or when it was never set.
 */
import { dayStartMs, formatLocal } from "@feldspur/core/time";
import { plural } from "@lingui/core/macro";
import { Trans, useLingui } from "@lingui/react/macro";
import { useId, useState, type FormEvent } from "react";
import type { DeviceRow, SessionView } from "../../../shared/api.ts";
import { ErrorNote } from "../../errors/index.ts";
import { formatDate } from "../../i18n/index.ts";
import { Button, Dialog, Field, LinkButton, TextInput } from "../../ui/index.ts";
import { useSessionChange } from "./useSessionChange.ts";
import styles from "./DeviceDate.module.css";

const DAY_MS = 86_400_000;

/**
 * The day the device's clock showed for its earliest file, before any correction of the day: what the dialog starts
 * from.
 *
 * @returns The calendar day (“2020-01-01”), or `null` if none of the device's files has a time.
 */
export function findDayShownByClock(device: DeviceRow, view: SessionView): string | null {
  const starts = view.rows.flatMap((row) => (row.deviceId === device.id && row.startMs !== null ? [row.startMs] : []));
  if (starts.length === 0) return null;
  return formatLocal(Math.min(...starts) - device.dateShiftDays * DAY_MS).slice(0, 10);
}

/** Whole days from one calendar day to another; `null` if `to` is no day (the field is empty or half typed). */
function daysBetween(from: string, to: string): number | null {
  const dayCount = (dayStartMs(to) - dayStartMs(from)) / DAY_MS;
  return Number.isInteger(dayCount) ? dayCount : null;
}

/**
 * The dialog “Datum der Geräteuhr war falsch”: says on which day the device's clock puts its first file and asks for
 * the right one. “Berichtigen” moves all files of the device by the days between the two as one undo step and
 * closes; the times of day stay, and so does the clock's offset. The day the clock showed takes the correction back.
 * The caller holds `open` and offers the dialog only for a device with a file that has a time.
 */
export function DeviceDate(props: { device: DeviceRow; view: SessionView; open: boolean; onClose: () => void }) {
  const { t } = useLingui();
  const formId = useId();
  const { label } = props.device;
  const clockDay = findDayShownByClock(props.device, props.view);
  return (
    <Dialog
      open={props.open}
      onClose={props.onClose}
      title={t({
        comment: "Heading of the dialog that corrects the day of a device's clock",
        message: "Datum der Geräteuhr war falsch",
      })}
      description={
        <Trans comment="Wrong date of a device's clock: sentence below the heading; {label}: the device's name">
          Stand die Uhr von {label} auf einem falschen Tag, etwa nach einem Batteriewechsel, trag hier den richtigen
          ein. Die Uhrzeiten bleiben, wie sie sind.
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
      {props.open && clockDay && (
        <CorrectDayForm
          id={formId}
          clockDay={clockDay}
          device={props.device}
          view={props.view}
          onDone={props.onClose}
        />
      )}
    </Dialog>
  );
}

/** The dialog's form, made anew each time it opens, so it starts from the device as it is now. */
function CorrectDayForm(props: {
  id: string;
  clockDay: string;
  device: DeviceRow;
  view: SessionView;
  onDone: () => void;
}) {
  const { i18n, t } = useLingui();
  const { device, clockDay } = props;
  const { session } = props.view;
  const change = useSessionChange(session.id);
  // A clock that was corrected before starts on the day it was moved to, an untouched one on the session's day.
  const initialDay = device.dateShiftDays
    ? formatLocal(dayStartMs(clockDay) + device.dateShiftDays * DAY_MS).slice(0, 10)
    : session.date;
  const [correctDay, setCorrectDay] = useState(initialDay);
  const shiftDays = daysBetween(clockDay, correctDay);
  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (shiftDays === null || change.isPending) return;
    if (shiftDays === device.dateShiftDays) return props.onDone();
    change.mutate((platform) => platform.setDeviceDateShift(device.id, shiftDays), { onSuccess: props.onDone });
  };
  const clockDayText = formatDate(clockDay, i18n.locale);
  const shiftText = useShiftText(shiftDays ?? 0, device.sourceCount);
  return (
    <form id={props.id} className={styles.deviceDate} onSubmit={submit}>
      <p>
        <Trans comment="Wrong date of a device's clock; {clockDayText}: the day its clock shows for the earliest file">
          Nach der Geräteuhr beginnt die erste Datei am <strong>{clockDayText}</strong>.
        </Trans>
      </p>
      <Field
        label={t({ comment: "Wrong date of a device's clock: label of the date field", message: "Richtiger Tag" })}
        hint={shiftDays === null ? undefined : shiftText}
      >
        <TextInput
          data-autofocus
          type="date"
          required
          value={correctDay}
          onChange={(event) => setCorrectDay(event.target.value)}
        />
      </Field>
      {device.dateShiftDays !== 0 && correctDay !== clockDay && (
        <p>
          <LinkButton onClick={() => setCorrectDay(clockDay)}>
            <Trans comment="Link in the dialog for a wrong date: puts the day the device's clock showed into the field">
              Wieder das Datum der Geräteuhr nehmen
            </Trans>
          </LinkButton>
        </p>
      )}
      {change.error && <ErrorNote error={change.error} />}
    </form>
  );
}

/**
 * What “Berichtigen” will do, for below the date field: how far the files move, or that nothing moves.
 *
 * @param shiftDays Whole days from the day the clock showed to the chosen one.
 * @param fileCount How many files the device has.
 */
function useShiftText(shiftDays: number, fileCount: number): string {
  const { t } = useLingui();
  const dayCount = Math.abs(shiftDays);
  if (shiftDays === 0) {
    return t({
      comment: "Wrong date of a device's clock: the chosen day is the one the clock shows",
      message: "So zeigt es die Geräteuhr, nichts wird verschoben.",
    });
  }
  return shiftDays > 0
    ? t({
        comment:
          "Wrong date of a device's clock; {fileCount}: files of the device; {dayCount}: days they move to a later day",
        message: `${plural(fileCount, { one: "# Datei des Geräts rückt", other: "Alle # Dateien des Geräts rücken" })} um ${plural(dayCount, { one: "# Tag", other: "# Tage" })} nach vorn.`,
      })
    : t({
        comment:
          "Wrong date of a device's clock; {fileCount}: files of the device; {dayCount}: days they move to an earlier day",
        message: `${plural(fileCount, { one: "# Datei des Geräts rückt", other: "Alle # Dateien des Geräts rücken" })} um ${plural(dayCount, { one: "# Tag", other: "# Tage" })} zurück.`,
      });
}
