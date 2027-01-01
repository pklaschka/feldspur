/**
 * The dialog “Uhrzeit eintragen” of a file: a time of day by hand for a file that has none in its data, or whose own
 * time is wrong. Says where the time comes from and how precise it is, because the accompanying log repeats both.
 */
import type { FieldSession } from "@feldspur/core";
import type { MessageDescriptor } from "@lingui/core";
import { msg } from "@lingui/core/macro";
import { Trans, useLingui } from "@lingui/react/macro";
import { useId, useState, type FormEvent } from "react";
import { contextKey } from "@feldspur/core/resolve";
import {
  PRECISION_UNCERTAINTY_MS,
  type Precision,
  type SessionView,
  type SourceView,
  type TimeOrigin,
} from "../../shared/api/index.ts";
import { ErrorNote } from "../errors/index.ts";
import { formatDate, formatPrecisionChoice, formatUncertainty, PRECISION_QUESTION } from "../i18n/index.ts";
import { Button, Dialog, Field, FieldGroup, Kbd, LinkButton, Note, PlainTimeInput, Segmented } from "../ui/index.ts";
import { EnteredTimeEvidenceList } from "./evidenceList/index.ts";
import styles from "./TimeEntry.module.css";
import { TimeEntrySubject } from "./TimeEntrySubject.tsx";
import { useDeleteTimeEvidenceFunction } from "./useDeleteTimeEvidenceFunction.ts";
import { useSessionChangeMutation } from "./useSessionChangeMutation.ts";
import { normalizePlainTimeString } from "../../shared/plain-time-string.ts";
import { getContextChoice } from "../model/index.ts";

/** Where the person knows the time from, in words, and how precise such a time usually is. */
const TIME_ORIGINS = {
  // lingui-set comment="Entering a time by hand: a choice under “Woher weißt du sie?”"
  estimated: { label: msg`Geschätzt`, usualPrecision: "near" },
  read: { label: msg`Abgelesen`, usualPrecision: "approx" },
  diary: { label: msg`Aus dem Tagebuch`, usualPrecision: "near" },
  // lingui-reset
} as const satisfies Record<TimeOrigin, { label: MessageDescriptor; usualPrecision: Precision }>;

/** The precisions the dialog offers. To the second is left to anchors and marks on the timeline. */
const PRECISIONS = ["approx", "near", "rough"] as const satisfies readonly Precision[];

/**
 * The dialog “Uhrzeit eintragen”: shows the file with what is known about when it was made, and asks for a time of
 * day, where it comes from and how precise it is. “Eintragen” saves as one undo step and closes; the file is then
 * placed at that time on the timeline, marked as entered by hand. A file that may leave the chronology can be kept as
 * context instead. Time evidence entered earlier is shown above the fields, each with a button that deletes it and
 * closes the dialog. Open while `source` is given; the form starts fresh every time.
 *
 * @param props.source The file to give a time; `undefined` keeps the dialog closed.
 */
export function TimeEntry(props: { source: SourceView | undefined; sessionView: SessionView; onClose: () => void }) {
  const { t } = useLingui();
  const formId = useId();
  const { source, sessionView } = props;
  const sessionChangeMutation = useSessionChangeMutation(sessionView.session.id);
  const fileLabel = source?.label ?? "";
  const closeDialog = () => {
    sessionChangeMutation.reset();
    props.onClose();
  };
  return (
    <Dialog
      className={styles.timeEntry}
      open={source !== undefined}
      onClose={closeDialog}
      dismiss="esc"
      title={t({
        comment: "Heading of the dialog that enters a time of day by hand; {fileLabel}: the file's short label",
        message: `Uhrzeit für ${fileLabel} eintragen`,
      })}
      actions={
        <>
          {source && getContextChoice(source, sessionView) === "offer" && (
            <LinkButton
              className={styles.keepAsContext}
              onClick={() =>
                sessionChangeMutation.mutate((platform) => platform.setContext(contextKey.source(source.id), true), {
                  onSuccess: closeDialog,
                })
              }
            >
              <Trans comment="Entering a time by hand: keeps the file without a time of day beside the chronology">
                Lieber als Kontext führen
              </Trans>
            </LinkButton>
          )}
          <Button onClick={closeDialog}>
            <Trans comment="Button that leaves a dialog without doing anything">Abbrechen</Trans>
          </Button>
          <Button variant="primary" type="submit" form={formId}>
            <Trans comment="Button that saves the time of day entered by hand">Eintragen</Trans>
            <Kbd>
              <Trans comment="Name of the Enter key, shown on the button it presses">Enter</Trans>
            </Kbd>
          </Button>
        </>
      }
    >
      {source && (
        <TimeEntryForm
          id={formId}
          source={source}
          sessionView={sessionView}
          sessionChangeMutation={sessionChangeMutation}
          onDone={closeDialog}
        />
      )}
    </Dialog>
  );
}

/** The dialog's form, recreated each time it opens. */
function TimeEntryForm(props: {
  id: string;
  source: SourceView;
  sessionView: SessionView;
  sessionChangeMutation: ReturnType<typeof useSessionChangeMutation>;
  onDone: () => void;
}) {
  const { source, sessionView, sessionChangeMutation } = props;
  const [typedTime, setTypedTime] = useState("");
  const [timeOrigin, setTimeOrigin] = useState<TimeOrigin>("estimated");
  // Null follows what is usual for the origin, until the person chooses.
  const [chosenPrecision, setChosenPrecision] = useState<Precision | null>(null);
  const [hasTriedSubmit, setHasTriedSubmit] = useState(false);
  const precision = chosenPrecision ?? TIME_ORIGINS[timeOrigin].usualPrecision;
  const plainTimeString = typedTime ? normalizePlainTimeString(typedTime) : null;
  const submitForm = (event: FormEvent) => {
    event.preventDefault();
    setHasTriedSubmit(true);
    if (plainTimeString === null || sessionChangeMutation.isPending) return;
    const manualTime = {
      sourceId: source.id,
      evidenceKind: "manual",
      plainTimeString,
      atMediaPosition: "",
      precision,
      origin: timeOrigin,
      note: "",
    } as const;
    sessionChangeMutation.mutate((platform) => platform.addTimeEvidence(manualTime), { onSuccess: props.onDone });
  };
  const deleteTimeEvidence = useDeleteTimeEvidenceFunction(sessionView.session.id, sessionChangeMutation);
  return (
    <form id={props.id} noValidate onSubmit={submitForm}>
      <TimeEntrySubject source={source} sessionView={sessionView} />
      <div className={styles.entryFields}>
        {/* Like “Lieber als Kontext führen” it acts at once and closes: the message with “Rückgängig” waits
            for that. */}
        <EnteredTimeEvidenceList
          source={source}
          onDelete={(evidenceId) => deleteTimeEvidence(evidenceId, { onSuccess: props.onDone })}
        />
        <Field
          layout="row"
          label={<Trans comment="Entering a time by hand: label of the field for the time of day">Uhrzeit</Trans>}
          error={hasTriedSubmit && plainTimeString === null && <Trans>Trag die Uhrzeit ein, zum Beispiel 11:05.</Trans>}
        >
          <PlainTimeField value={typedTime} onChange={setTypedTime} session={sessionView.session} />
        </Field>
        <OriginAndPrecisionChoices
          timeOrigin={timeOrigin}
          onTimeOriginChange={setTimeOrigin}
          precision={precision}
          onPrecisionChange={setChosenPrecision}
        />
      </div>
      {plainTimeString !== null && (
        <EntryOutcomeNote source={source} plainTimeString={plainTimeString} precision={precision} />
      )}
      {sessionChangeMutation.error && <ErrorNote error={sessionChangeMutation.error} />}
    </form>
  );
}

/** The time field with the day it is on beside it, or that nobody knows the day yet. */
function PlainTimeField(props: { value: string; onChange: (value: string) => void; session: FieldSession }) {
  const { i18n } = useLingui();
  const { session } = props;
  const sessionDateText = formatDate(session.date, i18n.locale);
  return (
    <span className={styles.plainTimeField}>
      <PlainTimeInput data-autofocus value={props.value} onChange={props.onChange} />
      <small className={styles.sessionDate}>
        {session.isDateUnknown ? (
          <Trans comment="Entering a time by hand, beside the time field: nobody knows yet what day the session was; a time of day does not say it">
            Das Datum ist noch offen.
          </Trans>
        ) : (
          <Trans comment="Entering a time by hand, beside the time field: the day of the session; {sessionDateText}: a date">
            am <time dateTime={session.date}>{sessionDateText}</time>
          </Trans>
        )}
      </small>
    </span>
  );
}

/** The two questions about the time: where it comes from and how precise it is. */
function OriginAndPrecisionChoices(props: {
  timeOrigin: TimeOrigin;
  onTimeOriginChange: (timeOrigin: TimeOrigin) => void;
  precision: Precision;
  onPrecisionChange: (precision: Precision) => void;
}) {
  const { i18n, t } = useLingui();
  const originQuestion = t({
    comment: "Entering a time by hand: question above three choices",
    message: "Woher weißt du sie?",
  });
  const precisionQuestion = i18n._(PRECISION_QUESTION);
  return (
    <>
      <FieldGroup layout="row" label={originQuestion}>
        <Segmented
          size="sm"
          className={styles.segmentedChoice}
          label={originQuestion}
          value={props.timeOrigin}
          onChange={props.onTimeOriginChange}
          choices={Object.entries(TIME_ORIGINS).map(([timeOriginKey, { label: originLabel }]) => ({
            value: timeOriginKey as TimeOrigin,
            label: i18n._(originLabel),
          }))}
        />
      </FieldGroup>
      <FieldGroup layout="row" label={precisionQuestion}>
        <Segmented
          size="sm"
          className={styles.segmentedChoice}
          label={precisionQuestion}
          value={props.precision}
          onChange={props.onPrecisionChange}
          choices={PRECISIONS.map((precision) => ({
            value: precision,
            label: formatPrecisionChoice(PRECISION_UNCERTAINTY_MS[precision], i18n),
          }))}
        />
      </FieldGroup>
    </>
  );
}

/** The effect of entering the time, in one sentence: where the file will be placed and how the log will name it. */
function EntryOutcomeNote(props: { source: SourceView; plainTimeString: string; precision: Precision }) {
  const { i18n } = useLingui();
  const { plainTimeString } = props;
  const uncertainty = formatUncertainty(PRECISION_UNCERTAINTY_MS[props.precision], i18n);
  return (
    <Note>
      {props.source.sourceKind === "photo" ? (
        <Trans comment="Entering a time by hand: what follows for a photo; {plainTimeString}: time of day, {uncertainty}: e.g. “5 Min.”">
          Das Foto liegt dann bei{" "}
          <strong>
            <time dateTime={plainTimeString}>{plainTimeString}</time> Uhr
          </strong>{" "}
          auf der Zeitachse, als „von Hand, ± {uncertainty}
          “. So steht es auch im Begleitprotokoll.
        </Trans>
      ) : (
        <Trans comment="Entering a time by hand: what follows for a recording or other file; {plainTimeString}: time of day, {uncertainty}: e.g. “5 Min.”">
          Die Datei beginnt dann um{" "}
          <strong>
            <time dateTime={plainTimeString}>{plainTimeString}</time> Uhr
          </strong>{" "}
          auf der Zeitachse, als „von Hand, ± {uncertainty}
          “. So steht es auch im Begleitprotokoll.
        </Trans>
      )}
    </Note>
  );
}
