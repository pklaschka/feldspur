/**
 * The form that creates the first session: name, date and place, and what sending it does. The overview of a project
 * without sessions (`FirstSession`) shows it; every later session is named in its own header (`NewSessionFields`).
 * After creating, the new session opens in its first room.
 */
import { Trans, useLingui } from "@lingui/react/macro";
import { useNavigate } from "@tanstack/react-router";
import { useState, type FormEvent, type ReactNode } from "react";
import type { NewSessionInput } from "../../shared/api.ts";
import { ErrorNote } from "../errors/index.ts";
import { Button, Field, TextInput } from "../ui/index.ts";
import { getToday } from "./today.ts";
import { useProject } from "./useProject.ts";
import { findAddedSessionId, useSessionMutations } from "./useSessionMutations.ts";
import styles from "./NewSessionForm.module.css";

/** What the form holds: the first session always gets a date, today's until another is typed. */
type FirstSessionDraft = NewSessionInput & { plainDateString: string };

/**
 * The form with name, date and place of a session to create, and below them an error from creating it.
 *
 * @param props.form The form's state from `useNewSessionForm`; the caller holds it, so it can show the draft elsewhere too.
 * @param props.id For a submit button outside the form (`CreateSessionButton` with `formId`), as in a dialog's actions.
 * @param props.children What follows the fields inside the form, such as its `CreateSessionButton`.
 */
export function NewSessionForm(props: { form: NewSessionFormState; id?: string; children?: ReactNode }) {
  return (
    <form id={props.id} noValidate className={styles.newSessionForm} onSubmit={props.form.submitForm}>
      <NewSessionFormFields form={props.form} />
      {props.children}
    </form>
  );
}

/**
 * The form's state and what sending it does.
 *
 * @returns The `draft` with `changeDraft`, `submitForm` for the form, `hasTriedSubmit` (true once sending was tried, so
 *   missing fields show their error) and the call's `createError` and `isPending`.
 */
export function useNewSessionForm() {
  const navigate = useNavigate();
  const { project } = useProject();
  const { createSessionMutation } = useSessionMutations();
  const [draft, setDraft] = useState<FirstSessionDraft>(() => ({ title: "", plainDateString: getToday(), place: "" }));
  const [hasTriedSubmit, setHasTriedSubmit] = useState(false);
  const submitForm = (event: FormEvent) => {
    event.preventDefault();
    setHasTriedSubmit(true);
    // A second press while the first is on its way would create the session twice.
    if (!draft.title.trim() || !draft.plainDateString || createSessionMutation.isPending) return;
    createSessionMutation.mutate(
      { title: draft.title.trim(), plainDateString: draft.plainDateString, place: draft.place.trim() },
      {
        onSuccess: (projectWithNewSession) => {
          const sessionId = findAddedSessionId(project, projectWithNewSession);
          // The session's address without a room: the router opens its first room.
          if (sessionId) void navigate({ to: "/session/$sessionId", params: { sessionId } });
        },
      },
    );
  };
  return {
    draft,
    changeDraft: (draftChange: Partial<FirstSessionDraft>) => setDraft({ ...draft, ...draftChange }),
    submitForm,
    hasTriedSubmit,
    createError: createSessionMutation.error,
    isPending: createSessionMutation.isPending,
  };
}

/** The state of a new session's form, as `useNewSessionForm` returns it. */
type NewSessionFormState = ReturnType<typeof useNewSessionForm>;

/**
 * The button that sends a `NewSessionForm` (“Einsatz anlegen”).
 *
 * @param props.formId The form's id, when the button stands outside it.
 */
export function CreateSessionButton(props: { formId?: string; disabled?: boolean }) {
  return (
    <Button variant="primary" type="submit" form={props.formId} disabled={props.disabled}>
      <Trans comment="Button that creates the session from the form">Einsatz anlegen</Trans>
    </Button>
  );
}

/** Name, date and place of the session to create. */
function NewSessionFormFields(props: { form: NewSessionFormState }) {
  const { t } = useLingui();
  const { draft, changeDraft, hasTriedSubmit } = props.form;
  return (
    <>
      <Field
        label={t({ comment: "New session: label of the field for its name", message: "Name" })}
        error={hasTriedSubmit && !draft.title.trim() && <Trans>Gib dem Einsatz einen Namen.</Trans>}
      >
        <TextInput
          data-autofocus
          value={draft.title}
          placeholder={t({
            comment: "New session: example in the empty field for the name",
            message: "z. B. Wochenmarkt Südstadt",
          })}
          onChange={(event) => changeDraft({ title: event.target.value })}
        />
      </Field>
      <div className={styles.dayAndPlace}>
        <Field
          label={t({ comment: "New session: label of the field for the day in the field", message: "Datum" })}
          error={hasTriedSubmit && !draft.plainDateString && <Trans>Trag den Tag ein, an dem du im Feld warst.</Trans>}
        >
          <TextInput
            type="date"
            value={draft.plainDateString}
            onChange={(event) => changeDraft({ plainDateString: event.target.value })}
          />
        </Field>
        <Field label={t({ comment: "New session: label of the field for the place", message: "Ort" })}>
          <TextInput
            value={draft.place}
            placeholder={t({ comment: "New session: placeholder in the field for the place", message: "freiwillig" })}
            onChange={(event) => changeDraft({ place: event.target.value })}
          />
        </Field>
      </div>
      {props.form.createError && <ErrorNote error={props.form.createError} />}
    </>
  );
}
