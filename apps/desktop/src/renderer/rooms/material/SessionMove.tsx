/**
 * The dialog “In anderen Einsatz legen”: moves a file, or the chosen files, into another session of the project or a
 * new one.
 */
import { Plural, Trans, useLingui } from "@lingui/react/macro";
import { useQuery } from "@tanstack/react-query";
import { useId, useState, type FormEvent } from "react";
import type { SessionView, SourceView } from "../../../shared/api.ts";
import { ErrorNote } from "../../errors/index.ts";
import { formatDate } from "../../i18n/index.ts";
import { getProjectQuery, usePlatform } from "../../platform/index.ts";
import { Button, Dialog, Field, RadioGroup, TextInput } from "../../ui/index.ts";
import { material } from "./store.ts";
import { useSessionMoveMutation } from "./useSessionMoveMutation.ts";
import styles from "./SessionMove.module.css";

/** The choice “a new session”; no session has this id. */
const NEW_SESSION_CHOICE = "";

/**
 * The dialog “In anderen Einsatz legen”: a choice among the other sessions of the project and “Neuer Einsatz”, which
 * asks for a name and takes its day from the files. “Verlegen” moves the files as one undo step and closes. The
 * files keep their time evidence, transcript and notes and get new short labels there; anchors and follow-up links
 * to files that stay are cut, which the dialog says beforehand. Open while `sources` names files.
 *
 * @param props.sources The files to move, one or several; an empty list keeps the dialog closed.
 * @param props.startOnNewSession Start on “Neuer Einsatz”, with the field for its name.
 */
export function SessionMove(props: {
  sources: readonly SourceView[];
  startOnNewSession?: boolean;
  sessionView: SessionView;
  onClose: () => void;
}) {
  const { t } = useLingui();
  const formId = useId();
  const fileCount = props.sources.length;
  return (
    <Dialog
      className={styles.sessionMove}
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
          sources={props.sources}
          startOnNewSession={props.startOnNewSession}
          sessionView={props.sessionView}
          onDone={props.onClose}
        />
      )}
    </Dialog>
  );
}

/** The dialog's form, made anew each time it opens, so nothing is chosen at first. */
function SessionChoiceForm(props: {
  id: string;
  sources: readonly SourceView[];
  startOnNewSession?: boolean;
  sessionView: SessionView;
  onDone: () => void;
}) {
  const { t } = useLingui();
  const { session } = props.sessionView;
  const sessionOptions = useSessionOptions(session.id);
  const sessionMoveMutation = useSessionMoveMutation(session.id);
  const [chosenSessionId, setChosenSessionId] = useState<string | null>(
    props.startOnNewSession ? NEW_SESSION_CHOICE : null,
  );
  const [newSessionTitle, setNewSessionTitle] = useState(props.startOnNewSession ? session.title : "");
  // Messages about missing choices appear only once the button was pressed.
  const [hasTriedSubmit, setHasTriedSubmit] = useState(false);
  const isIncomplete = chosenSessionId === null || (chosenSessionId === NEW_SESSION_CHOICE && !newSessionTitle.trim());
  const submitForm = (event: FormEvent) => {
    event.preventDefault();
    setHasTriedSubmit(true);
    if (isIncomplete || sessionMoveMutation.isPending) return;
    sessionMoveMutation.mutate(
      {
        sourceIds: props.sources.map((source) => source.id),
        sessionMoveTarget:
          chosenSessionId === NEW_SESSION_CHOICE ? { newTitle: newSessionTitle.trim() } : chosenSessionId,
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
    <form id={props.id} noValidate onSubmit={submitForm}>
      <RadioGroup
        legend={t({
          comment: "Moving files into another session: name of the group of choices",
          message: "Zieleinsatz",
        })}
        value={chosenSessionId}
        onChange={setChosenSessionId}
        choices={sessionOptions}
      />
      {chosenSessionId === NEW_SESSION_CHOICE && (
        <NewSessionTitleField
          value={newSessionTitle}
          showMissing={hasTriedSubmit && !newSessionTitle.trim()}
          onChange={setNewSessionTitle}
        />
      )}
      <WhatIsLostSentence />
      {hasTriedSubmit && chosenSessionId === null && <MissingSessionNote />}
      {sessionMoveMutation.error && <ErrorNote error={sessionMoveMutation.error} />}
    </form>
  );
}

/** Says that no target session is chosen yet, once “Verlegen” was pressed without one. */
function MissingSessionNote() {
  return (
    <p role="alert" className={styles.missingChoice}>
      <Trans>Wähl den Zieleinsatz.</Trans>
    </p>
  );
}

/** The field for the name of the new session; says so once “Verlegen” was pressed without one. */
function NewSessionTitleField(props: {
  value: string;
  showMissing: boolean;
  onChange: (newSessionTitle: string) => void;
}) {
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
function WhatIsLostSentence() {
  return (
    <p className={styles.lostLinks}>
      <Trans comment="Moving files into another session: what is lost, below the choices">
        Anker und Fortsetzungen zu Dateien, die hier bleiben, entfallen. Die Uhr des Geräts gleichst du im anderen
        Einsatz neu ab.
      </Trans>
    </p>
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
    .filter((otherSession) => otherSession.id !== sessionId)
    .map((otherSession) => ({
      value: otherSession.id,
      label: otherSession.title,
      description: <time dateTime={otherSession.date}>{formatDate(otherSession.date, i18n.locale)}</time>,
    }));
  const newSessionOption = {
    value: NEW_SESSION_CHOICE,
    label: t({ comment: "Moving files: the choice that creates a session for them", message: "Neuer Einsatz" }),
    description: t({
      comment: "Moving files: below the choice of a new session",
      message: "bekommt den Tag der Dateien, Ort und Zeitzone von diesem Einsatz",
    }),
  };
  return [...otherSessions, newSessionOption];
}
