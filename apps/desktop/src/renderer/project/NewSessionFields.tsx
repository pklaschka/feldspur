/**
 * The header of a session that was just created (“Neuer Einsatz”, design screen `neu`): its name, date and place as
 * fields in the header itself, instead of a dialog in front of it.
 */
import { useLingui } from "@lingui/react/macro";
import type { FocusEvent, KeyboardEvent, ReactNode } from "react";
import type { ProjectSession, SessionPatch } from "../../shared/api.ts";
import { TextInput } from "../ui/index.ts";
import { useSessionActions } from "./SessionActions.tsx";
import styles from "./NewSessionFields.module.css";

/** What changed in the fields against the session as it was created; a name left empty keeps the old one. */
function getNamingPatch(form: HTMLFormElement, session: ProjectSession): SessionPatch {
  const formData = new FormData(form);
  const title = String(formData.get("title") ?? "").trim();
  const plainDateString = String(formData.get("date") ?? "");
  const place = String(formData.get("place") ?? "").trim();
  return {
    ...(title && title !== session.title ? { title } : undefined),
    ...(plainDateString && plainDateString !== session.date ? { date: plainDateString } : undefined),
    ...(place !== session.place ? { place } : undefined),
  };
}

/**
 * How naming a session just created ends: Enter or leaving the fields saves what changed, as one step; Esc keeps the
 * session as it was created.
 *
 * @param onFinishedByKey Called before the fields go because of Enter or Esc.
 * @returns The form's key and blur handlers.
 */
function useFinishNaming(session: ProjectSession, onFinishedByKey: () => void) {
  const { finishNewSession } = useSessionActions();
  // Esc passes no form.
  const finishNaming = (form: HTMLFormElement | null) => finishNewSession(form ? getNamingPatch(form, session) : {});
  const handleKeyDown = (event: KeyboardEvent<HTMLFormElement>) => {
    if (event.nativeEvent.isComposing || (event.key !== "Enter" && event.key !== "Escape")) return;
    event.preventDefault();
    onFinishedByKey();
    finishNaming(event.key === "Enter" ? event.currentTarget : null);
  };
  // Moving between the fields keeps them; only leaving all of them saves.
  const handleBlur = (event: FocusEvent<HTMLFormElement>) => {
    if (!event.currentTarget.contains(event.relatedTarget)) finishNaming(event.currentTarget);
  };
  return { handleKeyDown, handleBlur };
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
  const { handleKeyDown, handleBlur } = useFinishNaming(session, props.onFinishedByKey);
  return (
    // eslint-disable-next-line jsx-a11y/no-noninteractive-element-interactions -- Enter, Escape and leaving the form finish the naming; the fields inside take the keys
    <form
      className={styles.newSessionFields}
      aria-label={t({
        comment: "Name of the fields in the header of a session just created",
        message: "Neuer Einsatz",
      })}
      onKeyDown={handleKeyDown}
      onBlur={handleBlur}
      onSubmit={(event) => event.preventDefault()}
    >
      {/* The page keeps its heading while the name is a field. */}
      <h1 data-visually-hidden>{session.title}</h1>
      <TextInput
        name="title"
        // eslint-disable-next-line jsx-a11y/no-autofocus -- the session was just created, and its name is what comes next
        autoFocus
        className={styles.titleInput}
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
      <p className={styles.namingHint}>
        {t`Gib dem Einsatz einen Namen. Alles andere kannst du später unter „Einsatzdaten“ nachtragen.`}
      </p>
    </form>
  );
}

/** A small field in the header with its label above it, so the label stays when the field has a value. */
function SmallField(props: { label: string; children: ReactNode }) {
  return (
    <label className={styles.smallField}>
      <span className={styles.smallFieldLabel}>{props.label}</span>
      {props.children}
    </label>
  );
}
