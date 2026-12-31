/**
 * The form that creates the first session: name, date and place, and what sending it does. The date may stay empty:
 * Feldspur then reads it from the material, as for every later session. The overview of a project without sessions
 * (`FirstSession`) shows it; every later session is named in its own header (`NewSessionFields`). After creating, the
 * new session opens in its first room.
 */
import { Trans, useLingui } from "@lingui/react/macro";
import { useNavigate } from "@tanstack/react-router";
import { useState, type FormEvent, type ReactNode } from "react";
import type { NewSessionInput } from "../../../shared/api.ts";
import { ErrorNote } from "../../errors/index.ts";
import { Button, Field, TextInput } from "../../ui/index.ts";
import { HalfTypedDateError, OptionalSessionDateInput } from "./OptionalSessionDateInput.tsx";
import { useProject } from "../useProject.ts";
import { findAddedSessionId, useSessionMutations } from "../sessionDetails/useSessionMutations.ts";
import styles from "./NewSessionForm.module.css";

/** The state of a new session's form, as `useNewSessionForm` returns it. */
type NewSessionFormState = ReturnType<typeof useNewSessionForm>;

/**
 * The form with name, date and place of a session to create, and below them an error from creating it.
 *
 * @param props.form The form's state from `useNewSessionForm`; the caller holds it, so it can show the draft elsewhere
 *   too.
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

/**
 * The form's state and what sending it does.
 *
 * @returns The `draft` with `changeDraft`, `submitForm` for the form, `hasTriedSubmit` (true once sending was tried, so
 *   missing fields show their error), `isDateHalfTyped` with its setter (the date is typed only in part, which holds
 *   sending back) and the call's `createError` and `isPending`.
 */
export function useNewSessionForm() {
  const navigate = useNavigate();
  const { project } = useProject();
  const { createSessionMutation } = useSessionMutations();
  // No date: Feldspur reads it from the material, unless one is typed (design, `neu`).
  const [draft, setDraft] = useState<NewSessionInput>({ title: "", plainDateString: null, place: "" });
  const [hasTriedSubmit, setHasTriedSubmit] = useState(false);
  const [isDateHalfTyped, setIsDateHalfTyped] = useState(false);
  const submitForm = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setHasTriedSubmit(true);
    // The draft knows nothing of a date typed only in part; asked here, the field says so itself.
    if (!event.currentTarget.checkValidity()) return;
    // A second press while the first is on its way would create the session twice.
    if (!draft.title.trim() || createSessionMutation.isPending) return;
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
    changeDraft: (draftChange: Partial<NewSessionInput>) => setDraft({ ...draft, ...draftChange }),
    submitForm,
    hasTriedSubmit,
    isDateHalfTyped,
    setIsDateHalfTyped,
    createError: createSessionMutation.error,
    isPending: createSessionMutation.isPending,
  };
}

/** Name, date and place of the session to create. */
function NewSessionFormFields(props: { form: NewSessionFormState }) {
  const { t } = useLingui();
  const { draft, changeDraft, hasTriedSubmit, isDateHalfTyped, setIsDateHalfTyped } = props.form;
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
      <div className={styles.dateAndPlace}>
        <Field
          label={t({ comment: "New session: label of the field for the day in the field", message: "Datum" })}
          error={isDateHalfTyped && <HalfTypedDateError />}
        >
          <OptionalSessionDateInput
            value={draft.plainDateString ?? ""}
            emptyText={t({
              comment:
                "First session: shown in the empty date field below the label “Datum”; the date will be read from the collected files",
              message: "aus dem Material",
            })}
            onChange={(event) => changeDraft({ plainDateString: event.target.value || null })}
            onIsHalfTypedChange={setIsDateHalfTyped}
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
