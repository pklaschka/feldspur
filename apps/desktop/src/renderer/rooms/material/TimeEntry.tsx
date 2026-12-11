/**
 * The dialog “Uhrzeit eintragen” of a file: a time of day by hand for a file that has none in its data, or whose own
 * time is wrong. Says where the time comes from and how precise it is, because the accompanying log repeats both.
 */
import type { MessageDescriptor } from "@lingui/core";
import { msg } from "@lingui/core/macro";
import { Trans, useLingui } from "@lingui/react/macro";
import { useId, useState, type FormEvent } from "react";
import { contextKey } from "@feldspur/core/resolve";
import {
  PRECISION_MS,
  type Precision,
  type SessionView,
  type SourceRow,
  type TimeOrigin,
} from "../../../shared/api.ts";
import { ErrorNote } from "../../errors/index.ts";
import { formatDate, formatDurationShort } from "../../i18n/index.ts";
import { Button, ClockInput, Dialog, Field, LinkButton, normalizeClock, Note, Segmented } from "../../ui/index.ts";
import { contextChoiceFor } from "./fileTasks.ts";
import styles from "./TimeEntry.module.css";
import { TimeEntrySubject } from "./TimeEntrySubject.tsx";
import { useSessionChange } from "./useSessionChange.ts";

/** Where the person knows the time from, in words, and how precise such a time usually is. */
const ORIGINS = {
  // lingui-set comment="Entering a time by hand: a choice under “Woher weißt du sie?”"
  estimated: { label: msg`Geschätzt`, usual: "near" },
  read: { label: msg`Abgelesen`, usual: "approx" },
  diary: { label: msg`Aus dem Tagebuch`, usual: "near" },
  // lingui-reset
} as const satisfies Record<TimeOrigin, { label: MessageDescriptor; usual: Precision }>;

/** The precisions the dialog offers. To the second is left to anchors and marks on the timeline. */
const PRECISIONS = ["approx", "near", "rough"] as const satisfies readonly Precision[];

/**
 * The dialog “Uhrzeit eintragen”: shows the file with what is known about when it was made, and asks for a time of
 * day, where it comes from and how precise it is. “Eintragen” saves as one undo step and closes; the file then lies
 * at that time on the timeline, marked as entered by hand. A file that may leave the chronology can be kept as
 * context instead. Open while `row` is given; the form starts fresh every time.
 *
 * @param props.row The file to give a time; `undefined` keeps the dialog closed.
 */
export function TimeEntry(props: { row: SourceRow | undefined; view: SessionView; onClose: () => void }) {
  const { t } = useLingui();
  const formId = useId();
  const { row, view } = props;
  const change = useSessionChange(view.session.id);
  const label = row?.label ?? "";
  const close = () => {
    change.reset();
    props.onClose();
  };
  return (
    <Dialog
      open={row !== undefined}
      onClose={close}
      dismiss="esc"
      title={t({
        comment: "Heading of the dialog that enters a time of day by hand; {label}: the file's short label",
        message: `Uhrzeit für ${label} eintragen`,
      })}
      actions={
        <>
          {row && contextChoiceFor(row, view) === "offer" && (
            <LinkButton
              className={styles.instead}
              onClick={() =>
                change.mutate((platform) => platform.setContext(contextKey.source(row.id), true), { onSuccess: close })
              }
            >
              <Trans comment="Entering a time by hand: keeps the file without a time of day beside the chronology">
                Lieber als Kontext führen
              </Trans>
            </LinkButton>
          )}
          <Button onClick={close}>
            <Trans comment="Button that leaves a dialog without doing anything">Abbrechen</Trans>
          </Button>
          <Button variant="primary" type="submit" form={formId}>
            <Trans comment="Button that saves the time of day entered by hand">Eintragen</Trans>
          </Button>
        </>
      }
    >
      {row && <EntryForm id={formId} row={row} view={view} change={change} onDone={close} />}
    </Dialog>
  );
}

/** The dialog's form, made anew each time it opens. */
function EntryForm(props: {
  id: string;
  row: SourceRow;
  view: SessionView;
  change: ReturnType<typeof useSessionChange>;
  onDone: () => void;
}) {
  const { row, view, change } = props;
  const [clock, setClock] = useState("");
  const [origin, setOrigin] = useState<TimeOrigin>("estimated");
  // Null follows what is usual for the origin, until the person chooses.
  const [chosen, setChosen] = useState<Precision | null>(null);
  const [submitTried, setSubmitTried] = useState(false);
  const precision = chosen ?? ORIGINS[origin].usual;
  const time = clock ? normalizeClock(clock) : null;
  const submit = (event: FormEvent) => {
    event.preventDefault();
    setSubmitTried(true);
    if (time === null || change.isPending) return;
    const input = { sourceId: row.id, kind: "manual", clock: time, atMedia: "", precision, origin, note: "" } as const;
    change.mutate((platform) => platform.addTime(input), { onSuccess: props.onDone });
  };
  return (
    <form id={props.id} noValidate className={styles.timeEntry} onSubmit={submit}>
      <TimeEntrySubject row={row} view={view} />
      <div className={styles.fields}>
        <Field
          layout="row"
          label={<Trans comment="Entering a time by hand: label of the field for the time of day">Uhrzeit</Trans>}
          error={submitTried && time === null && <Trans>Trag die Uhrzeit ein, zum Beispiel 11:05.</Trans>}
        >
          <ClockField value={clock} onChange={setClock} date={view.session.date} />
        </Field>
        <Choices origin={origin} onOrigin={setOrigin} precision={precision} onPrecision={setChosen} />
      </div>
      {time !== null && <Outcome row={row} time={time} precision={precision} />}
      {change.error && <ErrorNote error={change.error} />}
    </form>
  );
}

/** The time field with the day it is on beside it. */
function ClockField(props: { value: string; onChange: (value: string) => void; date: string }) {
  const { i18n } = useLingui();
  const date = formatDate(props.date, i18n.locale);
  return (
    <span className={styles.clock}>
      <ClockInput data-autofocus value={props.value} onChange={props.onChange} />
      <span className={styles.day}>
        <Trans comment="Entering a time by hand, beside the time field: the day of the session; {date}: a date">
          am {date}
        </Trans>
      </span>
    </span>
  );
}

/** The two questions about the time: where it comes from and how precise it is. */
function Choices(props: {
  origin: TimeOrigin;
  onOrigin: (origin: TimeOrigin) => void;
  precision: Precision;
  onPrecision: (precision: Precision) => void;
}) {
  const { i18n, t } = useLingui();
  const origins = t({
    comment: "Entering a time by hand: question above three choices",
    message: "Woher weißt du sie?",
  });
  const precisions = t({ comment: "Entering a time by hand: question above three choices", message: "Wie genau?" });
  return (
    <>
      <Field layout="row" label={origins}>
        <Segmented
          size="sm"
          className={styles.choice}
          label={origins}
          value={props.origin}
          onChange={props.onOrigin}
          options={Object.entries(ORIGINS).map(([value, origin]) => ({
            value: value as TimeOrigin,
            label: i18n._(origin.label),
          }))}
        />
      </Field>
      <Field layout="row" label={precisions}>
        <Segmented
          size="sm"
          className={styles.choice}
          label={precisions}
          value={props.precision}
          onChange={props.onPrecision}
          options={PRECISIONS.map((value) => {
            const span = formatDurationShort(PRECISION_MS[value], i18n.locale);
            return {
              value,
              label: t({
                comment: "Entering a time by hand: how precise the time is; {span}: a length such as “5 Min.”",
                message: `auf ${span}`,
              }),
            };
          })}
        />
      </Field>
    </>
  );
}

/** What entering the time leads to, in one sentence: where the file will lie and how the log will name it. */
function Outcome(props: { row: SourceRow; time: string; precision: Precision }) {
  const { i18n } = useLingui();
  const { time } = props;
  const span = formatDurationShort(PRECISION_MS[props.precision], i18n.locale);
  return (
    <Note>
      {props.row.kind === "photo" ? (
        <Trans comment="Entering a time by hand: what follows for a photo; {time}: time of day, {span}: e.g. “5 Min.”">
          Das Foto liegt dann bei <strong>{time}</strong> auf der Zeitachse, als „von Hand, ± {span}“. So steht es auch
          im Begleitprotokoll.
        </Trans>
      ) : (
        <Trans comment="Entering a time by hand: what follows for a recording or other file; {time}: time of day, {span}: e.g. “5 Min.”">
          Die Datei beginnt dann um <strong>{time}</strong> auf der Zeitachse, als „von Hand, ± {span}“. So steht es
          auch im Begleitprotokoll.
        </Trans>
      )}
    </Note>
  );
}
