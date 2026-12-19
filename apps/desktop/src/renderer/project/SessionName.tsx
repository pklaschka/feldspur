/**
 * A session's name in the header: the heading that turns into a text field for renaming (F2).
 */
import { useLingui } from "@lingui/react/macro";
import { useEffect, useRef, type KeyboardEvent } from "react";
import type { ProjectSession } from "../../shared/api.ts";
import { formatErrorLine } from "../errors/index.ts";
import { showToast, TextInput } from "../ui/index.ts";
import { useSessionActions } from "./SessionActions.tsx";
import { useSessions } from "./useSessions.ts";
import styles from "./SessionName.module.css";

/**
 * The header's `h1` with the session's name. While the session is being renamed, a text field stands in its place:
 * Enter or leaving the field saves, Esc keeps the old name, and so does a name left empty.
 */
export function SessionName(props: { session: ProjectSession }) {
  const { i18n, t } = useLingui();
  const sessionActions = useSessionActions();
  const { updateMutation } = useSessions();
  const { session } = props;
  const editing = sessionActions.renamingSessionId === session.id;
  const heading = useRef<HTMLHeadingElement>(null);
  // After Enter or Esc focus has no field to stay in; it goes to the heading that took the field's place.
  const byKey = useRef(false);
  useEffect(() => {
    if (editing || !byKey.current) return;
    byKey.current = false;
    heading.current?.focus();
  }, [editing]);
  const finish = (name: string | null) => {
    const title = name?.trim();
    if (title && title !== session.title) {
      updateMutation.mutate(
        { sessionId: session.id, patch: { title } },
        // The field is gone and the old name is back; without a message the new one would seem lost.
        { onError: (error) => showToast({ text: formatErrorLine(error, i18n) }) },
      );
    }
    sessionActions.stopRenaming();
  };
  const onKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.nativeEvent.isComposing) return;
    if (event.key !== "Enter" && event.key !== "Escape") return;
    event.preventDefault();
    byKey.current = true;
    finish(event.key === "Enter" ? event.currentTarget.value : null);
  };
  if (!editing) {
    return (
      <h1 ref={heading} tabIndex={-1} className={styles.sessionName}>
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
        className={styles.renaming}
        defaultValue={session.title}
        onFocus={(event) => event.currentTarget.select()}
        onKeyDown={onKeyDown}
        // A field that goes because of a key has already finished.
        onBlur={(event) => !byKey.current && finish(event.currentTarget.value)}
      />
    </>
  );
}
