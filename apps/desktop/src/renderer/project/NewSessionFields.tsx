/**
 * The header of a session that was just created (“Neuer Einsatz”, design screen `neu`): its name, date and place as
 * fields in the header itself, instead of a dialog in front of it.
 */
import { useLingui } from "@lingui/react/macro";
import type { FocusEvent, KeyboardEvent, ReactNode } from "react";
import type { ProjectSession, SessionPatch } from "../../shared/api.ts";
import { formatErrorLine } from "../errors/index.ts";
import { showToast, TextInput } from "../ui/index.ts";
import { useSessionActions } from "./SessionActions.tsx";
import { useSessions } from "./useSessions.ts";
import styles from "./NewSessionFields.module.css";

/** What changed in the fields against the session as it was created; a name left empty keeps the old one. */
function getNamingPatch(form: HTMLFormElement, session: ProjectSession): SessionPatch {
  const fields = new FormData(form);
  const title = String(fields.get("title") ?? "").trim();
  const date = String(fields.get("date") ?? "");
  const place = String(fields.get("place") ?? "").trim();
  return {
    ...(title && title !== session.title ? { title } : undefined),
    ...(date && date !== session.date ? { date } : undefined),
    ...(place !== session.place ? { place } : undefined),
  };
}

/**
 * Ends asking for a new session's name, date and place.
 *
 * @returns A function that saves what changed in the given fields as one step (nothing for `null`, as after Esc) and
 *   turns the header back into its plain form.
 */
function useFinishNewSession(session: ProjectSession) {
  const { i18n } = useLingui();
  const sessionActions = useSessionActions();
  const { updateMutation } = useSessions();
  return (form: HTMLFormElement | null) => {
    const patch = form ? getNamingPatch(form, session) : {};
    if (Object.keys(patch).length > 0)
      updateMutation.mutate(
        { sessionId: session.id, patch },
        // The fields are gone; without a message what was typed would seem lost.
        { onError: (error) => showToast({ tone: "bad", text: formatErrorLine(error, i18n) }) },
      );
    sessionActions.finishNewSession();
  };
}

/**
 * Name, date and place of a session just created, as fields in its header, with the name chosen to be typed over.
 * Enter or leaving the fields saves what changed, as one step; Esc keeps the session as it was created. Either way the
 * header turns back into its plain form. Shown by `SessionName` while `useSessionActions().newSessionId` names the
 * session.
 *
 * @param props.onFinishedByKey Called before the fields go because of Enter or Esc, so the heading that takes their
 *   place can take the focus.
 */
export function NewSessionFields(props: { session: ProjectSession; onFinishedByKey: () => void }) {
  const { t } = useLingui();
  const { session } = props;
  const finish = useFinishNewSession(session);
  const onKeyDown = (event: KeyboardEvent<HTMLFormElement>) => {
    if (event.nativeEvent.isComposing || (event.key !== "Enter" && event.key !== "Escape")) return;
    event.preventDefault();
    props.onFinishedByKey();
    finish(event.key === "Enter" ? event.currentTarget : null);
  };
  // Moving between the fields keeps them; only leaving all of them saves.
  const onBlur = (event: FocusEvent<HTMLFormElement>) => {
    if (!event.currentTarget.contains(event.relatedTarget)) finish(event.currentTarget);
  };
  return (
    <form
      className={styles.newSessionFields}
      aria-label={t({
        comment: "Name of the fields in the header of a session just created",
        message: "Neuer Einsatz",
      })}
      onKeyDown={onKeyDown}
      onBlur={onBlur}
      onSubmit={(event) => event.preventDefault()}
    >
      {/* The page keeps its heading while the name is a field. */}
      <h1 data-visually-hidden>{session.title}</h1>
      <TextInput
        name="title"
        autoFocus
        className={styles.title}
        aria-label={t({
          comment: "Name of the text field for the name of a session just created, in the header",
          message: "Name des Einsatzes",
        })}
        defaultValue={session.title}
        onFocus={(event) => event.currentTarget.select()}
      />
      <SmallField
        label={t({
          comment: "New session in the header: label of the field for the day in the field",
          message: "Datum",
        })}
      >
        <TextInput name="date" type="date" required defaultValue={session.date} />
      </SmallField>
      <SmallField label={t({ comment: "New session in the header: label of the field for the place", message: "Ort" })}>
        <TextInput
          name="place"
          defaultValue={session.place}
          placeholder={t({ comment: "New session in the header: placeholder of the place", message: "freiwillig" })}
        />
      </SmallField>
      <p className={styles.hint}>
        {t`Gib dem Einsatz einen Namen. Alles andere kannst du später unter „Einsatzdaten“ nachtragen.`}
      </p>
    </form>
  );
}

/** A small field in the header with its label above it, so the label stays when the field has a value. */
function SmallField(props: { label: string; children: ReactNode }) {
  return (
    <label className={styles.field}>
      <span className={styles.label}>{props.label}</span>
      {props.children}
    </label>
  );
}
