/**
 * The header of a session that was just created (“Neuer Einsatz”, design screen `neu`): its name, date and place as
 * fields in the header itself, instead of a dialog in front of it. The date stays empty while it follows the material.
 */
import { useLingui } from "@lingui/react/macro";
import { useId, useState, type FocusEvent, type KeyboardEvent, type ReactNode } from "react";
import type { ProjectSession, SessionPatch } from "../../shared/api.ts";
import { getTooltipProps, TextInput, Tooltip } from "../ui/index.ts";
import { useSessionActions } from "./SessionActions.tsx";
import styles from "./NewSessionFields.module.css";

/**
 * What changed in the fields against the session as it was created; a name left empty keeps the old one. A date typed
 * into the empty field of a session that follows its material is set by hand, even if it is the day it carries.
 */
function getNamingPatch(form: HTMLFormElement, session: ProjectSession): SessionPatch {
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
        autoFocus
        className={styles.titleInput}
        aria-label={t({
          comment: "Name of the text field for the name of a session just created, in the header",
          message: "Name des Einsatzes",
        })}
        defaultValue={session.title}
        onFocus={(event) => event.currentTarget.select()}
      />
      <DateField session={session} />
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

/**
 * The date of a session just created. While the date follows the material the field is empty and says so in place of
 * a value (the date input has no placeholder of its own); a tooltip tells that the date can be typed all the same.
 */
function DateField(props: { session: ProjectSession }) {
  const { t } = useLingui();
  const tooltipId = useId();
  const { session } = props;
  const [isDateEmpty, setIsDateEmpty] = useState(session.isDateFollowingMaterial);
  return (
    <>
      <SmallField
        label={t({
          comment: "New session in the header: label of the field for the day in the field",
          message: "Datum",
        })}
      >
        <TextInput
          name="date"
          type="date"
          defaultValue={session.isDateFollowingMaterial ? "" : session.date}
          onChange={(event) => setIsDateEmpty(event.currentTarget.value === "")}
          {...getTooltipProps(tooltipId, true)}
        />
        {/* Only a picture of a placeholder over the empty field: the tooltip says the same to a screen reader. */}
        {isDateEmpty && (
          <span className={styles.datePlaceholder} aria-hidden>
            {t({
              comment:
                "New session in the header: shown in the empty date field; the date will be read from the collected files",
              message: "aus dem Material",
            })}
          </span>
        )}
      </SmallField>
      <Tooltip id={tooltipId} describes>
        {t`Feldspur liest das Datum aus dem Material. Du kannst es hier schon eintragen.`}
      </Tooltip>
    </>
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
