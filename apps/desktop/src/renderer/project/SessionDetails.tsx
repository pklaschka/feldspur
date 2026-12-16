/**
 * The dialog “Einsatzdaten”: name, date, place and time zone of a session, who was present (`PresentResearchers.tsx`),
 * how far a diary entry reaches back, free
 * extra fields for the source citation (a DOI, a project number), and what the dataset details say for this session
 * only (`SessionDataset.tsx`).
 *
 * Nothing waits for a “Speichern” button: a field is saved when it is left, and the foot says so. “Änderungen
 * verwerfen” restores what was there when the dialog opened. Every save is one step of the history.
 */
import { Trans, useLingui } from "@lingui/react/macro";
import { useQuery } from "@tanstack/react-query";
import type { DatasetInfo } from "@feldspur/core/model";
import { cleanDataset } from "@feldspur/media/dataset";
import { useRef, useState } from "react";
import type { ProjectSession, SessionPatch, SessionView } from "../../shared/api.ts";
import { getTimeZones, formatZoneName } from "../i18n/index.ts";
import { ErrorNote } from "../errors/index.ts";
import { getSessionViewQuery, usePlatform } from "../platform/index.ts";
import { announce, Button, Dialog, Field, Select, TextInput } from "../ui/index.ts";
import { isSameDataset } from "./DatasetFields.tsx";
import { ExtraFields, toExtraRecord, type ExtraPair } from "./ExtraFields.tsx";
import { PresentResearchers } from "./PresentResearchers.tsx";
import { SAVED, SavedMark } from "./SavedMark.tsx";
import { SessionDataset } from "./SessionDataset.tsx";
import { useSessions } from "./useSessions.ts";
import styles from "./SessionDetails.module.css";

/** What the form holds while it is open. Texts as typed; `changes` turns them into what is saved. */
interface Draft {
  title: string;
  date: string;
  place: string;
  timeZone: string;
  lookback: string;
  extra: ExtraPair[];
  /** Dataset details that hold for this session only; an empty field counts as in the project. */
  dataset: DatasetInfo;
}

/** The form's fields filled with what the project holds for the session, the diary lookback as text for its field. */
function toDraft(sessionView: SessionView): Draft {
  const { session } = sessionView;
  return {
    title: session.title,
    date: session.date,
    place: session.place,
    timeZone: session.timeZone,
    lookback: String(sessionView.diaryLookbackMinutes),
    extra: Object.entries(session.extra),
    dataset: session.dataset,
  };
}

/** Minutes from the text of the field; a comma counts as a decimal point. `null` for anything but 0 to 1440. */
function parseMinutes(text: string): number | null {
  const minutes = Number(text.trim().replace(",", "."));
  return text.trim() && Number.isFinite(minutes) && minutes >= 0 && minutes <= 1440 ? minutes : null;
}

/**
 * What differs between the form and the project, as the fields to save.
 *
 * @param draft The form as typed.
 * @param saved The same fields as the project has them (`toDraft(view)`).
 * @returns Only fields that changed and can be saved: a name left empty, a missing date and a reach that is no
 *   number of minutes stay out (their field says what is wrong). `null` if nothing is left.
 */
export function getChanges(draft: Draft, saved: Draft): SessionPatch | null {
  const patch: SessionPatch = {};
  const title = draft.title.trim();
  if (title && title !== saved.title) patch.title = title;
  if (draft.date && draft.date !== saved.date) patch.plainDateString = draft.date;
  if (draft.place.trim() !== saved.place) patch.place = draft.place.trim();
  if (draft.timeZone !== saved.timeZone) patch.timeZone = draft.timeZone;
  const minutes = parseMinutes(draft.lookback);
  if (minutes !== null && minutes !== parseMinutes(saved.lookback)) patch.diaryLookbackMinutes = minutes;
  const extra = toExtraRecord(draft.extra);
  if (JSON.stringify(extra) !== JSON.stringify(toExtraRecord(saved.extra))) patch.extra = extra;
  if (!isSameDataset(draft.dataset, saved.dataset)) patch.dataset = cleanDataset(draft.dataset);
  return Object.keys(patch).length ? patch : null;
}

/**
 * The dialog “Einsatzdaten” for one session: its name, date, place and time zone, how far back a diary entry reaches,
 * free extra fields for the source citation, and the dataset details that hold for this session only. There is no
 * “Speichern” button: a field is saved when it is left, each save is one undo step, and “Änderungen verwerfen”
 * restores what was there when the dialog opened.
 *
 * @param props.session The session to edit; `undefined` keeps the dialog closed.
 * @param props.onDelete Called with the session's id when “Einsatz löschen…” is chosen; the caller asks.
 */
export function SessionDetails(props: {
  session: ProjectSession | undefined;
  onClose: () => void;
  onDelete: (sessionId: string) => void;
}) {
  const platform = usePlatform();
  const { session } = props;
  // While the dialog closes it still shows the session it was opened for; every opening starts a fresh form.
  const [lastId, setLastId] = useState(session?.id);
  const [round, setRound] = useState(0);
  if (session?.id !== lastId) {
    setLastId(session?.id);
    if (session) setRound(round + 1);
  }
  const [shown, setShown] = useState(session);
  if (session && session !== shown) setShown(session);
  const { data: sessionView } = useQuery({
    ...getSessionViewQuery(platform, shown?.id ?? ""),
    enabled: Boolean(shown),
  });
  if (!sessionView) return null;
  return (
    <Form
      key={`${sessionView.session.id}:${round}`}
      open={Boolean(session)}
      sessionView={sessionView}
      onClose={props.onClose}
      onDelete={props.onDelete}
    />
  );
}

// long-function: the fields share one draft and one way of saving; apart they would pass both around
function Form(props: {
  open: boolean;
  sessionView: SessionView;
  onClose: () => void;
  onDelete: (sessionId: string) => void;
}) {
  const { t } = useLingui();
  const { updateMutation } = useSessions();
  const sessionId = props.sessionView.session.id;
  const saved = toDraft(props.sessionView);
  const [opened] = useState(saved);
  const [draft, setDraft] = useState(saved);
  // Errors show once a field was left, not while typing.
  const [left, setLeft] = useState(false);
  const change = (part: Partial<Draft>) => setDraft({ ...draft, ...part });
  // What is on its way to the project: leaving a field and closing the dialog may ask to save the same thing twice.
  const sent = useRef<Draft | null>(null);
  const save = (next: Draft = draft) => {
    setLeft(true);
    const patch = getChanges(next, (updateMutation.isPending && sent.current) || saved);
    if (!patch) return;
    sent.current = next;
    updateMutation.mutate(
      { sessionId, patch },
      {
        onSuccess: () => announce(t(SAVED)),
      },
    );
  };
  const discard = () => {
    setDraft(opened);
    save(opened);
  };
  const leave = () => {
    // Esc leaves the field without a blur: what was typed there is saved all the same.
    save();
    props.onClose();
  };
  const dirty = getChanges(opened, saved) !== null || getChanges(draft, saved) !== null;
  return (
    <Dialog
      open={props.open}
      onClose={leave}
      dismiss="esc"
      title={t({ comment: "Heading of the dialog with a session's details", message: "Einsatzdaten" })}
      actions={
        <>
          <Button
            variant="ghost"
            className={styles.delete}
            tooltip={<Trans>Nimmt den Einsatz aus dem Projekt. Die Originaldateien bleiben, wo sie sind.</Trans>}
            onClick={() => props.onDelete(sessionId)}
          >
            <Trans comment="Button in the session's details: asks whether to delete the session">
              Einsatz löschen…
            </Trans>
          </Button>
          <SavedMark
            count={updateMutation.submittedAt}
            shown={updateMutation.isSuccess && !updateMutation.isPending}
            className={styles.saved}
          />
          <Button variant="ghost" disabled={!dirty || updateMutation.isPending} onClick={discard}>
            <Trans comment="Button: restores the details as they were when the dialog was opened">
              Änderungen verwerfen
            </Trans>
          </Button>
          <Button variant="primary" onClick={leave}>
            <Trans comment="Button that closes a dialog whose changes are already saved">Fertig</Trans>
          </Button>
        </>
      }
    >
      <div className={styles.sessionDetails} onBlur={() => save()}>
        <Field
          layout="row"
          label={t({ comment: "Session details: label of the field for the name", message: "Name" })}
          error={left && !draft.title.trim() && <Trans>Ein Einsatz braucht einen Namen.</Trans>}
        >
          <TextInput data-autofocus value={draft.title} onChange={(event) => change({ title: event.target.value })} />
        </Field>
        <Field
          layout="row"
          label={t({ comment: "Session details: label of the field for the day in the field", message: "Datum" })}
          error={left && !draft.date && <Trans>Trag den Tag ein, an dem du im Feld warst.</Trans>}
          hint={
            <Trans>
              Mit einem anderen Tag wandern von Hand eingetragene Uhrzeiten und die Notierzeiten im Tagebuch mit. Zeiten
              aus Dateien bleiben, wie sie sind.
            </Trans>
          }
        >
          <TextInput
            type="date"
            className={styles.date}
            value={draft.date}
            onChange={(event) => change({ date: event.target.value })}
          />
        </Field>
        <Field
          layout="row"
          label={t({ comment: "Session details: label of the field for the place", message: "Ort" })}
          hint={<Trans>Freiwillig. Steht im Kopf des Einsatztranskripts.</Trans>}
        >
          <TextInput value={draft.place} onChange={(event) => change({ place: event.target.value })} />
        </Field>
        <Field
          layout="row"
          label={t({ comment: "Session details: label of the choice of time zone", message: "Zeitzone" })}
          hint={<Trans>Gilt für alle Uhrzeiten dieses Einsatzes: Zeitstempel in UTC stehen in dieser Ortszeit.</Trans>}
        >
          <Select
            value={draft.timeZone}
            onChange={(event) => {
              // A choice is complete at once; it does not wait for the field to be left.
              const next = { ...draft, timeZone: event.target.value };
              setDraft(next);
              save(next);
            }}
          >
            {getTimeZones(draft.timeZone).map((zone) => (
              <option key={zone} value={zone}>
                {formatZoneName(zone, draft.date)}
              </option>
            ))}
          </Select>
        </Field>
        <PresentResearchers sessionId={sessionId} />
        <Field
          layout="row"
          label={t({
            comment: "Session details: label of the field for how many minutes a diary entry reaches back",
            message: "Tagebuch reicht zurück",
          })}
          error={
            left && parseMinutes(draft.lookback) === null && <Trans>Trag eine Zahl von 0 bis 1440 Minuten ein.</Trans>
          }
          hint={<Trans>So viele Minuten vor der notierten Uhrzeit beginnt, worauf sich ein Eintrag bezieht.</Trans>}
        >
          <span className={styles.minutes}>
            <TextInput
              inputMode="decimal"
              value={draft.lookback}
              onChange={(event) => change({ lookback: event.target.value })}
            />
            <Trans comment="Unit after the field for the number of minutes">Minuten</Trans>
          </span>
        </Field>
        <ExtraFields
          pairs={draft.extra}
          onChange={(extra, complete) => {
            const next = { ...draft, extra };
            setDraft(next);
            if (complete) save(next);
          }}
        />
        <SessionDataset
          value={draft.dataset}
          saved={updateMutation.isSuccess && !updateMutation.isPending ? updateMutation.submittedAt : 0}
          onChange={(dataset, complete) => {
            const next = { ...draft, dataset };
            setDraft(next);
            if (complete) save(next);
          }}
        />
        {updateMutation.error && <ErrorNote error={updateMutation.error} />}
      </div>
    </Dialog>
  );
}
