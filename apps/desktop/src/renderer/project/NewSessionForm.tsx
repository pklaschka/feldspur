/**
 * The form that creates a session: name, date and place, and what sending it does. The dialog “Neuer Einsatz”
 * (`NewSession`) and the overview of a project without sessions (`FirstSession`) both show it. After creating, the new
 * session opens in its first room.
 */
import { Trans, useLingui } from "@lingui/react/macro";
import { useNavigate } from "@tanstack/react-router";
import { useState, type FormEvent, type ReactNode } from "react";
import type { NewSessionInput } from "../../shared/api.ts";
import { ErrorNote } from "../errors/index.ts";
import { Button, Field, TextInput } from "../ui/index.ts";
import { getToday } from "./today.ts";
import { useProject } from "./useProject.ts";
import { findAddedSession, useSessions } from "./useSessions.ts";
import styles from "./NewSessionForm.module.css";

/**
 * The form's state and what sending it does.
 *
 * @param onDone Called once the session exists, before the app moves on to it (the dialog closes itself here).
 * @returns The `draft` with `change`, `submit` for the form, `submitTried` (true once sending was tried, so missing
 *   fields show their error) and the call's `error` and `pending`.
 */
export function useNewSession(onDone?: () => void) {
  const navigate = useNavigate();
  const { project } = useProject();
  const { createMutation } = useSessions();
  const [draft, setDraft] = useState<NewSessionInput>(() => ({ title: "", date: getToday(), place: "" }));
  const [submitTried, setSubmitTried] = useState(false);
  const submit = (event: FormEvent) => {
    event.preventDefault();
    setSubmitTried(true);
    // A second press while the first is on its way would create the session twice.
    if (!draft.title.trim() || !draft.date || createMutation.isPending) return;
    createMutation.mutate(
      { title: draft.title.trim(), date: draft.date, place: draft.place.trim() },
      {
        onSuccess: (after) => {
          const sessionId = findAddedSession(project, after);
          onDone?.();
          // The session's address without a room: the router opens its first room.
          if (sessionId) void navigate({ to: "/session/$sessionId", params: { sessionId } });
        },
      },
    );
  };
  return {
    draft,
    change: (part: Partial<NewSessionInput>) => setDraft({ ...draft, ...part }),
    submit,
    submitTried,
    error: createMutation.error,
    pending: createMutation.isPending,
  };
}

/** The state of a new session's form, as `useNewSession` returns it. */
type NewSessionForm = ReturnType<typeof useNewSession>;

/**
 * The form with name, date and place of a session to create, and below them an error from creating it.
 *
 * @param props.form The form's state from `useNewSession`; the caller holds it, so it can show the draft elsewhere too.
 * @param props.id For a submit button outside the form (`CreateButton` with `form`), as in a dialog's actions.
 * @param props.children What follows the fields inside the form, such as its `CreateButton`.
 */
export function NewSessionForm(props: { form: NewSessionForm; id?: string; children?: ReactNode }) {
  return (
    <form id={props.id} noValidate className={styles.newSessionForm} onSubmit={props.form.submit}>
      <Fields form={props.form} />
      {props.children}
    </form>
  );
}

/** Name, date and place of the session to create. */
function Fields(props: { form: NewSessionForm }) {
  const { t } = useLingui();
  const { draft, change, submitTried } = props.form;
  return (
    <>
      <Field
        label={t({ comment: "New session: label of the field for its name", message: "Name" })}
        error={submitTried && !draft.title.trim() && <Trans>Gib dem Einsatz einen Namen.</Trans>}
      >
        <TextInput
          data-autofocus
          value={draft.title}
          placeholder={t({
            comment: "New session: example in the empty field for the name",
            message: "z. B. Wochenmarkt Südstadt",
          })}
          onChange={(event) => change({ title: event.target.value })}
        />
      </Field>
      <div className={styles.dayAndPlace}>
        <Field
          label={t({ comment: "New session: label of the field for the day in the field", message: "Datum" })}
          error={submitTried && !draft.date && <Trans>Trag den Tag ein, an dem du im Feld warst.</Trans>}
        >
          <TextInput type="date" value={draft.date} onChange={(event) => change({ date: event.target.value })} />
        </Field>
        <Field label={t({ comment: "New session: label of the field for the place", message: "Ort" })}>
          <TextInput
            value={draft.place}
            placeholder={t({ comment: "New session: placeholder in the field for the place", message: "freiwillig" })}
            onChange={(event) => change({ place: event.target.value })}
          />
        </Field>
      </div>
      {props.form.error && <ErrorNote error={props.form.error} />}
    </>
  );
}

/**
 * The button that sends a `NewSessionForm` (“Einsatz anlegen”).
 *
 * @param props.form The form's id, when the button stands outside it.
 */
export function CreateButton(props: { form?: string; disabled?: boolean }) {
  return (
    <Button variant="primary" type="submit" form={props.form} disabled={props.disabled}>
      <Trans comment="Button that creates the session from the form">Einsatz anlegen</Trans>
    </Button>
  );
}
