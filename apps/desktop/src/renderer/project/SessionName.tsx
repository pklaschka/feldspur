/**
 * A session's name in the header and in the bar's session menu: the heading that turns into a text field for renaming
 * (F2), and the menu with what can be done to a session as a whole.
 */
import type { I18n } from "@lingui/core";
import { useLingui } from "@lingui/react/macro";
import { useEffect, useRef, type KeyboardEvent } from "react";
import type { ProjectInfo } from "../../shared/api.ts";
import { useCommandInfo } from "../commands/index.ts";
import { describeError } from "../errors/index.ts";
import { MenuButton, MenuItem, MenuSeparator, showToast, TextInput } from "../ui/index.ts";
import { SESSION_COMMANDS } from "./commands.ts";
import { useSessionDesk } from "./SessionDesk.tsx";
import { useSessions } from "./useSessions.ts";

type Session = ProjectInfo["sessions"][number];

/** Says in a message why a call failed. */
function tellFailure(error: Error, i18n: I18n): void {
  const shown = describeError(error, i18n);
  showToast({ text: shown.hint ? `${shown.title} ${shown.hint}` : shown.title });
}

/**
 * The header's `h1` with the session's name. While the session is being renamed, a text field stands in its place:
 * Enter or leaving the field saves, Esc keeps the old name, and so does a name left empty.
 */
export function SessionName(props: { session: Session }) {
  const { i18n, t } = useLingui();
  const desk = useSessionDesk();
  const { update } = useSessions();
  const { session } = props;
  const editing = desk.renaming === session.id;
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
      update.mutate(
        { sessionId: session.id, patch: { title } },
        // The field is gone and the old name is back; without a message the new one would seem lost.
        { onError: (error) => tellFailure(error, i18n) },
      );
    }
    desk.stopRenaming();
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
      <h1 ref={heading} tabIndex={-1} className="min-w-0 truncate text-[22px] leading-tight font-semibold outline-none">
        {session.title}
      </h1>
    );
  }
  return (
    <>
      {/* The page keeps its heading while the name is a field. */}
      <h1 className="sr-only">{session.title}</h1>
      <TextInput
        autoFocus
        aria-label={t({
          comment: "Name of the text field that replaces the session's name in the header while renaming",
          message: "Name des Einsatzes",
        })}
        className="h-9 max-w-[32rem] min-w-[12rem] flex-1 font-serif text-[20px] font-semibold"
        defaultValue={session.title}
        onFocus={(event) => event.currentTarget.select()}
        onKeyDown={onKeyDown}
        // A field that goes because of a key has already finished.
        onBlur={(event) => !byKey.current && finish(event.currentTarget.value)}
      />
    </>
  );
}

/**
 * The menu on a session's row in the bar on the left (“Mehr zu …”): opens the session's details (“Einsatzdaten…”),
 * renames it or deletes it. The menu only says what is wanted; the dialogs belong to the session desk
 * (`SessionDeskProvider`).
 *
 * @param props.className Classes for the button, which the bar shows only on the row in use.
 */
export function SessionMenu(props: { session: Session; className?: string }) {
  const { t } = useLingui();
  const desk = useSessionDesk();
  const rename = useCommandInfo(SESSION_COMMANDS.renameSession);
  const { id, title } = props.session;
  return (
    <MenuButton
      iconOnly
      variant="rail"
      size="sm"
      align="end"
      className={props.className}
      label={t({
        comment: "Name of the button with three dots next to a session in the bar; {title}: the session's name",
        message: `Mehr zu „${title}“`,
      })}
    >
      <MenuItem icon="pen" onSelect={() => desk.details(id)}>
        {t({ comment: "Entry in a session's menu: opens its details", message: "Einsatzdaten…" })}
      </MenuItem>
      <MenuItem keys={rename.keys} ariaKeys={rename.ariaKeys} onSelect={() => desk.rename(id)}>
        {t({ comment: "Entry in a session's menu: renames the session", message: "Umbenennen" })}
      </MenuItem>
      <MenuSeparator />
      <MenuItem onSelect={() => desk.remove(id)}>
        {t({ comment: "Entry in a session's menu: asks whether to delete it", message: "Einsatz löschen…" })}
      </MenuItem>
    </MenuButton>
  );
}
