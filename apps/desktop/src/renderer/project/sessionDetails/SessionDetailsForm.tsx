import { getRecordingsPlainDateTimeRange, toPlainTimeString, type PlainDateTimeMs } from "@feldspur/core/time";
import { Trans, useLingui } from "@lingui/react/macro";
import { useRef, useState } from "react";
import type { SessionView } from "../../../shared/api.ts";
import { getTimeZones, formatZoneName } from "../../i18n/index.ts";
import { ErrorNote } from "../../errors/index.ts";
import { announce, Button, Dialog, Field, SAVED, SavedMark, Select, TextInput } from "../../ui/index.ts";
import { ExtraFields } from "./ExtraFields.tsx";
import { PresentResearchers } from "../people/PresentResearchers.tsx";
import { SessionDataset } from "./SessionDataset.tsx";
import {
  getSessionPatch,
  parseLookbackMinutes,
  toSessionDetailsDraft,
  type SessionDetailsDraft,
} from "./sessionDetailsDraft.ts";
import { useSessionMutations } from "./useSessionMutations.ts";
import styles from "./SessionDetailsForm.module.css";

/** How a field of the form hands on what was typed; `isComplete` saves at once, without waiting for leaving. */
type DraftChange = (changedFields: Partial<SessionDetailsDraft>, isComplete?: boolean) => void;

/**
 * The open dialog “Einsatzdaten” for one session, with its fields and its footer. It keeps the draft of every field and
 * saves what changed when a field is left, a choice is made or the dialog closes. Mount it anew for every opening
 * (`key`), so “Änderungen verwerfen” knows what was there when the dialog opened.
 *
 * @param props.open Whether the dialog shows; while it closes it still shows the session it was opened for.
 * @param props.onDelete Called with the session's id when “Einsatz löschen…” is chosen; the caller asks.
 */
export function SessionDetailsForm(props: {
  open: boolean;
  sessionView: SessionView;
  onClose: () => void;
  onDelete: (sessionId: string) => void;
}) {
  const { t } = useLingui();
  const sessionId = props.sessionView.session.id;
  const { draft, hasChanges, isFieldLeft, saveDraft, changeDraft, discardDraft, updateSessionMutation } =
    useSessionDetailsDraft(props.sessionView);
  const leave = () => {
    // Esc leaves the field without a blur: what was typed there is saved all the same.
    saveDraft();
    props.onClose();
  };
  const isSaved = updateSessionMutation.isSuccess && !updateSessionMutation.isPending;
  return (
    <Dialog
      className={styles.sessionDetailsForm}
      open={props.open}
      onClose={leave}
      dismiss="esc"
      title={t({ comment: "Heading of the dialog with a session's details", message: "Einsatzdaten" })}
      actions={
        <SessionDetailsActions
          savedAt={updateSessionMutation.submittedAt}
          isSaved={isSaved}
          canDiscard={hasChanges && !updateSessionMutation.isPending}
          onDelete={() => props.onDelete(sessionId)}
          onDiscard={discardDraft}
          onDone={leave}
        />
      }
    >
      <div className={styles.dialogContent} onBlur={() => saveDraft()}>
        <TitleAndDateFields
          draft={draft}
          isFieldLeft={isFieldLeft}
          sessionView={props.sessionView}
          onChange={changeDraft}
        />
        <PlaceField place={draft.place} onChange={(place) => changeDraft({ place })} />
        <TimeZoneField draft={draft} onChange={(timeZone) => changeDraft({ timeZone }, true)} />
        <PresentResearchers sessionId={sessionId} />
        <LookbackField draft={draft} isFieldLeft={isFieldLeft} onChange={changeDraft} />
        <ExtraFields
          extraPairs={draft.extraPairs}
          onChange={(extraPairs, isComplete) => changeDraft({ extraPairs }, isComplete)}
        />
        <SessionDataset
          sessionDataset={draft.dataset}
          savedAt={isSaved ? updateSessionMutation.submittedAt : 0}
          onChange={(dataset, isComplete) => changeDraft({ dataset }, isComplete)}
        />
        {updateSessionMutation.error && <ErrorNote error={updateSessionMutation.error} />}
      </div>
    </Dialog>
  );
}

/**
 * The fields for the session's name and its day in the field, each with what is wrong once it was left. Below the day
 * stands where the date comes from and what changing it does.
 */
function TitleAndDateFields(props: {
  draft: SessionDetailsDraft;
  isFieldLeft: boolean;
  /** Its earliest file with a place on the clock says where the date comes from. */
  sessionView: SessionView;
  onChange: DraftChange;
}) {
  const { t } = useLingui();
  const { draft, isFieldLeft } = props;
  // While the date is unknown, a recording with a typed time of day is there, but does not say where the date comes
  // from.
  const firstRecordingStartPlainDateTimeMs = props.sessionView.session.isDateUnknown
    ? null
    : (getRecordingsPlainDateTimeRange(props.sessionView.sources)?.startPlainDateTimeMs ?? null);
  return (
    <>
      <Field
        layout="row"
        label={t({ comment: "Session details: label of the field for the name", message: "Name" })}
        error={isFieldLeft && !draft.title.trim() && <Trans>Ein Einsatz braucht einen Namen.</Trans>}
      >
        <TextInput
          data-autofocus
          value={draft.title}
          onChange={(event) => props.onChange({ title: event.target.value })}
        />
      </Field>
      <Field
        layout="row"
        label={t({ comment: "Session details: label of the field for the day in the field", message: "Datum" })}
        error={
          // An empty field is right while the date is to come from the material.
          isFieldLeft &&
          !draft.plainDateString &&
          !draft.isDateFollowingMaterial && <Trans>Trag den Tag ein, an dem du im Feld warst.</Trans>
        }
        hint={
          <>
            <DateOriginSentence
              isDateFollowingMaterial={draft.isDateFollowingMaterial}
              firstRecordingStartPlainDateTimeMs={firstRecordingStartPlainDateTimeMs}
            />{" "}
            <Trans comment="Session details, below the date, after the sentence on where the date comes from: what changing the day does">
              Änderst du den Tag, ziehen von Hand eingetragene Uhrzeiten mit. Zeiten aus Dateien bleiben.
            </Trans>
          </>
        }
      >
        <TextInput
          type="date"
          className={styles.dateInput}
          value={draft.plainDateString}
          onChange={(event) => props.onChange({ plainDateString: event.target.value, isDateFollowingMaterial: false })}
        />
      </Field>
    </>
  );
}

/**
 * Where the session's date comes from, as a sentence below the date field: read from the material, with the time of
 * day at which its earliest recording starts (“Aus dem Material gelesen: erste Datei um 09:57 Uhr.”), still to be read
 * while no file says what day it was, or typed by hand.
 */
function DateOriginSentence(props: {
  isDateFollowingMaterial: boolean;
  firstRecordingStartPlainDateTimeMs: PlainDateTimeMs | null;
}) {
  if (!props.isDateFollowingMaterial) {
    return (
      <Trans comment="Session details, below the date: the date was typed, not read from files">
        Von Hand eingetragen.
      </Trans>
    );
  }
  if (props.firstRecordingStartPlainDateTimeMs === null) {
    return (
      <Trans comment="Session details, below the date: the date will follow the collected files once one of them says what day it was; a typed time of day does not">
        Wird aus dem Material gelesen, sobald eine Datei ein Datum hat.
      </Trans>
    );
  }
  const firstPlainTimeString = toPlainTimeString(props.firstRecordingStartPlainDateTimeMs, { smallestUnit: "minute" });
  return (
    <Trans comment="Session details, below the date: the date is the day of the earliest recording; {firstPlainTimeString}: its time of day, hh:mm">
      Aus dem Material gelesen: erste Datei um <time dateTime={firstPlainTimeString}>{firstPlainTimeString}</time> Uhr.
    </Trans>
  );
}

/** The field for the place of the session, which stands in the head of the session transcript. */
function PlaceField(props: { place: string; onChange: (place: string) => void }) {
  const { t } = useLingui();
  return (
    <Field
      layout="row"
      label={t({ comment: "Session details: label of the field for the place", message: "Ort" })}
      hint={<Trans>Freiwillig. Steht im Kopf des Einsatztranskripts.</Trans>}
    >
      <TextInput value={props.place} onChange={(event) => props.onChange(event.target.value)} />
    </Field>
  );
}

/** The choice of the session's time zone, each named with its offset on the session's day. A choice saves at once. */
function TimeZoneField(props: { draft: SessionDetailsDraft; onChange: (timeZone: string) => void }) {
  const { t } = useLingui();
  const { draft } = props;
  return (
    <Field
      layout="row"
      label={t({ comment: "Session details: label of the choice of time zone", message: "Zeitzone" })}
      hint={<Trans>Gilt für alle Uhrzeiten dieses Einsatzes: Zeitstempel in UTC stehen in dieser Ortszeit.</Trans>}
    >
      <Select value={draft.timeZone} onChange={(event) => props.onChange(event.target.value)}>
        {getTimeZones(draft.timeZone).map((timeZone) => (
          <option key={timeZone} value={timeZone}>
            {formatZoneName(timeZone, draft.plainDateString)}
          </option>
        ))}
      </Select>
    </Field>
  );
}

/** The field for how many minutes a diary entry reaches back, with its unit and what is wrong once it was left. */
function LookbackField(props: { draft: SessionDetailsDraft; isFieldLeft: boolean; onChange: DraftChange }) {
  const { t } = useLingui();
  const isWrong = props.isFieldLeft && parseLookbackMinutes(props.draft.lookbackMinutesText) === null;
  return (
    <Field
      layout="row"
      label={t({
        comment: "Session details: label of the field for how many minutes a diary entry reaches back",
        message: "Tagebuch reicht zurück",
      })}
      error={isWrong && <Trans>Trag eine Zahl von 0 bis 1440 Minuten ein.</Trans>}
      hint={<Trans>So viele Minuten vor der notierten Uhrzeit beginnt, worauf sich ein Eintrag bezieht.</Trans>}
    >
      {/* plain: holds the number field and its unit side by side; no element says “unit” */}
      <span className={styles.minutesUnit}>
        <TextInput
          inputMode="decimal"
          value={props.draft.lookbackMinutesText}
          onChange={(event) => props.onChange({ lookbackMinutesText: event.target.value })}
        />
        <Trans comment="Unit after the field for the number of minutes">Minuten</Trans>
      </span>
    </Field>
  );
}

/**
 * The footer of “Einsatzdaten”: “Einsatz löschen…” at the far left, the mark that the last change is saved, “Änderungen
 * verwerfen” and “Fertig”.
 *
 * @param props.savedAt When the last save was sent; the mark settles anew with every save.
 */
function SessionDetailsActions(props: {
  savedAt: number;
  isSaved: boolean;
  canDiscard: boolean;
  onDelete: () => void;
  onDiscard: () => void;
  onDone: () => void;
}) {
  return (
    <>
      <Button
        variant="ghost"
        className={styles.deleteButton}
        tooltip={<Trans>Nimmt den Einsatz aus dem Projekt. Die Originaldateien bleiben, wo sie sind.</Trans>}
        onClick={props.onDelete}
      >
        <Trans comment="Button in the session's details: asks whether to delete the session">Einsatz löschen…</Trans>
      </Button>
      <SavedMark savedAt={props.savedAt} isShown={props.isSaved} className={styles.savedMark} />
      <Button variant="ghost" disabled={!props.canDiscard} onClick={props.onDiscard}>
        <Trans comment="Button: restores the details as they were when the dialog was opened">
          Änderungen verwerfen
        </Trans>
      </Button>
      <Button variant="primary" onClick={props.onDone}>
        <Trans comment="Button that closes a dialog whose changes are already saved">Fertig</Trans>
      </Button>
    </>
  );
}

/**
 * The draft of “Einsatzdaten” and how it is saved: what changed goes to the project once, also when leaving a field
 * and closing the dialog both ask for it.
 *
 * @returns The draft with its setter, the draft as the dialog opened, whether anything differs from the project or
 *   from the opening, whether a field was left (errors show only then), `saveDraft`, `changeDraft` (saves at once with
 *   `isComplete`), and the mutation that saves.
 */
function useSessionDetailsDraft(sessionView: SessionView) {
  const { t } = useLingui();
  const { updateSessionMutation } = useSessionMutations();
  const sessionId = sessionView.session.id;
  const savedDraft = toSessionDetailsDraft(sessionView);
  const [openedDraft] = useState(savedDraft);
  const [draft, setDraft] = useState(savedDraft);
  // Errors show once a field was left, not while typing.
  const [isFieldLeft, setIsFieldLeft] = useState(false);
  // What is on its way to the project: leaving a field and closing the dialog may ask to save the same thing twice.
  const sentDraftRef = useRef<SessionDetailsDraft | null>(null);
  const saveDraft = (draftToSave: SessionDetailsDraft = draft) => {
    setIsFieldLeft(true);
    const sessionPatch = getSessionPatch(
      draftToSave,
      (updateSessionMutation.isPending && sentDraftRef.current) || savedDraft,
    );
    if (!sessionPatch) return;
    sentDraftRef.current = draftToSave;
    updateSessionMutation.mutate({ sessionId, patch: sessionPatch }, { onSuccess: () => announce(t(SAVED)) });
  };
  const changeDraft: DraftChange = (changedFields, isComplete = false) => {
    const changedDraft = { ...draft, ...changedFields };
    setDraft(changedDraft);
    if (isComplete) saveDraft(changedDraft);
  };
  const discardDraft = () => {
    setDraft(openedDraft);
    saveDraft(openedDraft);
  };
  const hasChanges = getSessionPatch(openedDraft, savedDraft) !== null || getSessionPatch(draft, savedDraft) !== null;
  return { draft, hasChanges, isFieldLeft, saveDraft, changeDraft, discardDraft, updateSessionMutation };
}
