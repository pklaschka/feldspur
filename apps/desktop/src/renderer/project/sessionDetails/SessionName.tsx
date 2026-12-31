/**
 * A session's name in the header: the heading that turns into a text field for renaming (F2), or into the fields of a
 * session just created (`NewSessionFields`).
 */
import type { FieldSession } from "@feldspur/core";
import { useLingui } from "@lingui/react/macro";
import { useEffect, useRef, type FocusEvent, type KeyboardEvent } from "react";
import { useErrorToast } from "../../errors/index.ts";
import { TextInput } from "../../ui/index.ts";
import { NewSessionFields } from "../overview/NewSessionFields.tsx";
import { useSessionActions } from "./SessionActions.tsx";
import { useSessionMutations } from "./useSessionMutations.ts";
import styles from "./SessionName.module.css";

/**
 * The header's `h1` with the session's name. While the session is being renamed, a text field stands in its place:
 * Enter or leaving the field saves, Esc keeps the old name, and so does a name left empty. Right after the session was
 * created, its name, date and place stand there as fields (`NewSessionFields`); the header leaves out its own date and
 * place meanwhile (`useSessionActions().newSessionId`).
 */
export function SessionName(props: { session: FieldSession }) {
  const { t } = useLingui();
  const sessionActions = useSessionActions();
  const { session } = props;
  const isNaming = sessionActions.newSessionId === session.id;
  const isRenaming = isNaming || sessionActions.renamingSessionId === session.id;
  const { headingRef, handleKeyDown, handleBlur, markFinishedByKey } = useSessionRenaming(session, isRenaming);
  if (isNaming) return <NewSessionFields session={session} onFinishedByKey={markFinishedByKey} />;
  if (!isRenaming) {
    return (
      <h1 ref={headingRef} tabIndex={-1} className={styles.sessionName}>
        {session.title}
      </h1>
    );
  }
  return (
    <>
      {/* The page keeps its heading while the name is a field. */}
      <h1 data-visually-hidden>{session.title}</h1>
      <TextInput
        // eslint-disable-next-line jsx-a11y/no-autofocus -- the field appears because the person chose to rename
        autoFocus
        aria-label={t({
          comment: "Name of the text field that replaces the session's name in the header while renaming",
          message: "Name des Einsatzes",
        })}
        className={styles.renameInput}
        defaultValue={session.title}
        onFocus={(event) => event.currentTarget.select()}
        onKeyDown={handleKeyDown}
        onBlur={handleBlur}
      />
    </>
  );
}

/**
 * Renaming a session in the header: saving the typed name, and focus after Enter or Esc, which goes to the heading that
 * takes the field's place.
 *
 * @param isRenaming Whether the name is a field now, for renaming or right after the session was created.
 * @returns The heading's ref, the field's key and blur handlers, and `markFinishedByKey` for fields that end by a key
 *   on their own (`NewSessionFields`).
 */
function useSessionRenaming(session: FieldSession, isRenaming: boolean) {
  const showErrorToast = useErrorToast();
  const sessionActions = useSessionActions();
  const { updateSessionMutation } = useSessionMutations();
  const headingRef = useRef<HTMLHeadingElement>(null);
  // After Enter or Esc focus has no field to stay in; it goes to the heading that took the field's place.
  const isFinishedByKeyRef = useRef(false);
  // Syncs the focus with the end of renaming: the heading takes it over from the field that is gone.
  useEffect(() => {
    if (isRenaming || !isFinishedByKeyRef.current) return;
    isFinishedByKeyRef.current = false;
    headingRef.current?.focus();
  }, [isRenaming]);
  const finishRenaming = (typedName: string | null) => {
    const title = typedName?.trim();
    if (title && title !== session.title) {
      updateSessionMutation.mutate(
        { sessionId: session.id, patch: { title } },
        // The field is gone and the old name is back; without a message the new one would seem lost.
        { onError: showErrorToast },
      );
    }
    sessionActions.stopRenaming();
  };
  const handleKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.nativeEvent.isComposing) return;
    if (event.key !== "Enter" && event.key !== "Escape") return;
    event.preventDefault();
    isFinishedByKeyRef.current = true;
    finishRenaming(event.key === "Enter" ? event.currentTarget.value : null);
  };
  // A field that goes because of a key has already finished.
  const handleBlur = (event: FocusEvent<HTMLInputElement>) =>
    !isFinishedByKeyRef.current && finishRenaming(event.currentTarget.value);
  const markFinishedByKey = () => (isFinishedByKeyRef.current = true);
  return { headingRef, handleKeyDown, handleBlur, markFinishedByKey };
}
