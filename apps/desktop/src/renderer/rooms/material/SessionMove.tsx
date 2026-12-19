/**
 * The dialog “In anderen Einsatz legen”: moves a file, or the chosen files, into another session of the project or a
 * new one.
 */
import { Plural, Trans, useLingui } from "@lingui/react/macro";
import { useQuery } from "@tanstack/react-query";
import { useId, useState, type FormEvent } from "react";
import type { SessionView, SourceRow } from "../../../shared/api.ts";
import { ErrorNote } from "../../errors/index.ts";
import { formatDate } from "../../i18n/index.ts";
import { getProjectQuery, usePlatform } from "../../platform/index.ts";
import { Button, Dialog, Field, RadioGroup, TextInput } from "../../ui/index.ts";
import { material } from "./store.ts";
import { useSessionMoveMutation } from "./useSessionMoveMutation.ts";
import styles from "./SessionMove.module.css";

/** The choice “a new session”; no session has this id. */
const NEW_SESSION = "";

/**
 * The dialog “In anderen Einsatz legen”: a choice among the other sessions of the project and “Neuer Einsatz”, which
 * asks for a name and takes its day from the files. “Verlegen” moves the files as one undo step and closes. The
 * files keep their time evidence, transcript and notes and get new short labels there; anchors and follow-up links
 * to files that stay are cut, which the dialog says beforehand. Open while `rows` names files.
 *
 * @param props.rows The files to move, one or several; an empty list keeps the dialog closed.
 * @param props.startOnNewSession Start on “Neuer Einsatz”, with the field for its name.
 */
export function SessionMove(props: {
  rows: readonly SourceRow[];
  startOnNewSession?: boolean;
  view: SessionView;
  onClose: () => void;
}) {
  const { t } = useLingui();
  const formId = useId();
  const fileCount = props.rows.length;
  return (
    <Dialog
      open={fileCount > 0}
      onClose={props.onClose}
      title={t({
        comment: "Heading of the dialog that moves files into another session",
        message: "In anderen Einsatz legen",
      })}
      description={
        <Plural
          comment="Moving files into another session: sentence below the heading; #: how many files"
          value={fileCount}
          one="# Datei zieht mit Zeitbelegen, Mitschrift und Notizen um und bekommt dort ein neues Kurzzeichen."
          other="# Dateien ziehen mit Zeitbelegen, Mitschrift und Notizen um und bekommen dort neue Kurzzeichen."
        />
      }
      actions={
        <>
          <Button onClick={props.onClose}>
            <Trans comment="Button that leaves a dialog without doing anything">Abbrechen</Trans>
          </Button>
          <Button variant="primary" type="submit" form={formId}>
            <Trans comment="Button that moves the files into the chosen session">Verlegen</Trans>
          </Button>
        </>
      }
    >
      {fileCount > 0 && (
        <SessionChoiceForm
          id={formId}
          rows={props.rows}
          startOnNewSession={props.startOnNewSession}
          view={props.view}
          onDone={props.onClose}
        />
      )}
    </Dialog>
  );
}

/**
 * The sessions files can go to, as choices: every other session of the project with its day, then “Neuer Einsatz”.
 *
 * @param sessionId The session the files are in; it is not offered.
 */
function useSessionOptions(sessionId: string) {
  const { i18n, t } = useLingui();
  const platform = usePlatform();
  const { data: project } = useQuery(getProjectQuery(platform));
  const otherSessions = (project?.sessions ?? [])
    .filter((other) => other.id !== sessionId)
    .map((other) => ({ value: other.id, label: other.title, description: formatDate(other.date, i18n.locale) }));
  const newSessionOption = {
    value: NEW_SESSION,
    label: t({ comment: "Moving files: the choice that creates a session for them", message: "Neuer Einsatz" }),
    description: t({
      comment: "Moving files: below the choice of a new session",
      message: "bekommt den Tag der Dateien, Ort und Zeitzone von diesem Einsatz",
    }),
  };
  return [...otherSessions, newSessionOption];
}

/** The dialog's form, made anew each time it opens, so nothing is chosen at first. */
function SessionChoiceForm(props: {
  id: string;
  rows: readonly SourceRow[];
  startOnNewSession?: boolean;
  view: SessionView;
  onDone: () => void;
}) {
  const { t } = useLingui();
  const { session } = props.view;
  const options = useSessionOptions(session.id);
  const sessionMoveMutation = useSessionMoveMutation(session.id);
  const [chosenSessionId, setChosenSessionId] = useState<string | null>(props.startOnNewSession ? NEW_SESSION : null);
  const [newSessionTitle, setNewSessionTitle] = useState(props.startOnNewSession ? session.title : "");
  // Messages about missing choices appear only once the button was pressed.
  const [submitTried, setSubmitTried] = useState(false);
  const isIncomplete = chosenSessionId === null || (chosenSessionId === NEW_SESSION && !newSessionTitle.trim());
  const submit = (event: FormEvent) => {
    event.preventDefault();
    setSubmitTried(true);
    if (isIncomplete || sessionMoveMutation.isPending) return;
    sessionMoveMutation.mutate(
      {
        sourceIds: props.rows.map((row) => row.id),
        target: chosenSessionId === NEW_SESSION ? { newTitle: newSessionTitle.trim() } : chosenSessionId,
      },
      {
        // The step's own message (with “Rückgängig”) says what happened; the selection has nothing left to act on.
        onSuccess: () => {
          material.send({ type: "chooseNone" });
          props.onDone();
        },
      },
    );
  };
  return (
    <form id={props.id} noValidate className={styles.sessionMove} onSubmit={submit}>
      <RadioGroup
        legend={t({
          comment: "Moving files into another session: name of the group of choices",
          message: "Zieleinsatz",
        })}
        value={chosenSessionId}
        onChange={setChosenSessionId}
        options={options}
      />
      {chosenSessionId === NEW_SESSION && (
        <NewSessionTitleField
          value={newSessionTitle}
          showMissing={submitTried && !newSessionTitle.trim()}
          onChange={setNewSessionTitle}
        />
      )}
      <WhatIsLost />
      {submitTried && chosenSessionId === null && (
        <p role="alert" className={styles.missing}>
          <Trans>Wähl den Zieleinsatz.</Trans>
        </p>
      )}
      {sessionMoveMutation.error && <ErrorNote error={sessionMoveMutation.error} />}
    </form>
  );
}

/** The field for the name of the new session; says so once “Verlegen” was pressed without one. */
function NewSessionTitleField(props: { value: string; showMissing: boolean; onChange: (name: string) => void }) {
  const { t } = useLingui();
  return (
    <Field
      label={t({
        comment: "Moving files: label of the field for the new session's name",
        message: "Name des Einsatzes",
      })}
      error={props.showMissing && <Trans>Gib dem neuen Einsatz einen Namen.</Trans>}
    >
      <TextInput
        // eslint-disable-next-line jsx-a11y/no-autofocus -- the field appears because the person chose a new session
        autoFocus
        autoComplete="off"
        value={props.value}
        onChange={(event) => props.onChange(event.target.value)}
      />
    </Field>
  );
}

/** The sentence below the choices: what moving into another session gives up. */
function WhatIsLost() {
  return (
    <p className={styles.cut}>
      <Trans comment="Moving files into another session: what is lost, below the choices">
        Anker und Fortsetzungen zu Dateien, die hier bleiben, entfallen. Die Uhr des Geräts gleichst du im anderen
        Einsatz neu ab.
      </Trans>
    </p>
  );
}
