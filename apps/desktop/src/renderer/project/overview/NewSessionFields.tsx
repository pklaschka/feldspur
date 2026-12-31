/**
 * The header of a session that was just created (“Neuer Einsatz”, design screen `neu`): its name, date and place as
 * fields in the header itself, instead of a dialog in front of it. The date stays empty while it follows the material.
 */
import type { FieldSession } from "@feldspur/core";
import { useLingui } from "@lingui/react/macro";
import { useId, useState, type FocusEvent, type KeyboardEvent } from "react";
import type { SessionPatch } from "../../../shared/api.ts";
import { Icon, TextInput } from "../../ui/index.ts";
import { HalfTypedDateError, OptionalSessionDateInput } from "./OptionalSessionDateInput.tsx";
import { useSessionActions } from "../sessionDetails/SessionActions.tsx";
import styles from "./NewSessionFields.module.css";

/**
 * Name, date and place of a session just created, as fields in its header, with the name chosen to be typed over.
 * Enter or leaving the fields saves what changed, as one step; Esc keeps the session as it was created. Either way the
 * header turns back into its plain form. While the date is typed only in part, the fields stay and say so. Shown by
 * `SessionName` while `useSessionActions().newSessionId` names the session.
 *
 * @param props.onFinishedByKey Called before the fields go because of Enter or Esc, so the heading that takes their
 *   place can take the focus.
 */
export function NewSessionFields(props: { session: FieldSession; onFinishedByKey: () => void }) {
  const { t } = useLingui();
  const { session } = props;
  const errorId = useId();
  const [isDateHalfTyped, setIsDateHalfTyped] = useState(false);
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
      <OptionalSessionDateInput
        name="date"
        aria-label={t({
          comment: "New session in the header: name of the field for the day in the field",
          message: "Datum",
        })}
        defaultValue={session.isDateFollowingMaterial ? "" : session.date}
        aria-invalid={isDateHalfTyped}
        aria-errormessage={isDateHalfTyped ? errorId : undefined}
        onIsHalfTypedChange={setIsDateHalfTyped}
        emptyText={t({
          comment:
            "New session in the header: shown in the empty date field; the date will be read from the collected files",
          message: "Datum: aus dem Material",
        })}
      />
      <TextInput
        name="place"
        className={styles.placeInput}
        aria-label={t({ comment: "New session in the header: name of the field for the place", message: "Ort" })}
        defaultValue={session.place}
        placeholder={t({
          comment: "New session in the header: shown in the empty field for the place, which may stay empty",
          message: "Ort, freiwillig",
        })}
      />
      <NamingHintOrDateError dateErrorId={isDateHalfTyped ? errorId : null} />
    </form>
  );
}

/**
 * The end of the line: that a name is enough for now, or, while the date is typed only in part, the error about it.
 *
 * @param props.dateErrorId Id of the error, which the date field names as its own; `null` while there is none.
 */
function NamingHintOrDateError({ dateErrorId }: { dateErrorId: string | null }) {
  const { t } = useLingui();
  if (dateErrorId !== null) {
    return (
      <p id={dateErrorId} role="alert" className={styles.dateError}>
        <Icon name="warning" />
        <HalfTypedDateError />
      </p>
    );
  }
  return (
    <p className={styles.namingHint}>
      {t`Gib dem Einsatz einen Namen. Alles andere kannst du später unter „Einsatzdaten“ nachtragen.`}
    </p>
  );
}

/**
 * How naming a session just created ends: Enter or leaving the fields saves what changed, as one step; Esc keeps the
 * session as it was created. A date typed only in part keeps the fields, so it is not lost.
 *
 * @param onFinishedByKey Called before the fields go because of Enter or Esc.
 * @returns The form's key and blur handlers.
 */
function useFinishNaming(session: FieldSession, onFinishedByKey: () => void) {
  const { finishNewSession } = useSessionActions();
  // Esc passes no form.
  const finishNaming = (form: HTMLFormElement | null) => finishNewSession(form ? getNamingPatch(form, session) : {});
  const handleKeyDown = (event: KeyboardEvent<HTMLFormElement>) => {
    if (event.nativeEvent.isComposing || (event.key !== "Enter" && event.key !== "Escape")) return;
    event.preventDefault();
    if (event.key === "Enter" && !event.currentTarget.checkValidity()) return;
    onFinishedByKey();
    finishNaming(event.key === "Enter" ? event.currentTarget : null);
  };
  // Moving between the fields keeps them; only leaving all of them saves.
  const handleBlur = (event: FocusEvent<HTMLFormElement>) => {
    if (event.currentTarget.contains(event.relatedTarget) || !event.currentTarget.checkValidity()) return;
    finishNaming(event.currentTarget);
  };
  return { handleKeyDown, handleBlur };
}

/**
 * What changed in the fields against the session as it was created; a name left empty keeps the old one. A date typed
 * into the empty field of a session that follows its material is set by hand, even if it is the day it carries.
 */
function getNamingPatch(form: HTMLFormElement, session: FieldSession): SessionPatch {
  const formData = new FormData(form);
  const title = String(formData.get("title") ?? "").trim();
  const plainDateString = String(formData.get("date") ?? "");
  const place = String(formData.get("place") ?? "").trim();
  const isDateTyped = plainDateString !== "" && (session.isDateFollowingMaterial || plainDateString !== session.date);
  return {
    ...(title && title !== session.title ? { title } : undefined),
    ...(isDateTyped ? { plainDateString } : undefined),
    ...(place !== session.place ? { place } : undefined),
  };
}
