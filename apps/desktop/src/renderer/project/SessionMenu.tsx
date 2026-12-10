import { useLingui } from "@lingui/react/macro";
import type { ProjectSession } from "../../shared/api.ts";
import { useCommandInfo } from "../commands/index.ts";
import { MenuButton, MenuItem, MenuSeparator } from "../ui/index.ts";
import { SESSION_COMMANDS } from "./commands.ts";
import { useSessionDesk } from "./SessionDesk.tsx";

/**
 * The menu on a session's row in the bar on the left (“Mehr zu …”): opens the session's details (“Einsatzdaten…”),
 * renames it or deletes it. The menu only says what is wanted; the dialogs belong to the session desk
 * (`SessionDeskProvider`).
 *
 * @param props.className Classes for the button, which the bar shows only on the row in use.
 */
export function SessionMenu(props: { session: ProjectSession; className?: string }) {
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
        {t(SESSION_COMMANDS.sessionDetails.label)}
      </MenuItem>
      <MenuItem keys={rename.keys} ariaKeys={rename.ariaKeys} onSelect={() => desk.rename(id)}>
        {t({ comment: "Entry in a session's menu: renames the session", message: "Umbenennen" })}
      </MenuItem>
      <MenuSeparator />
      <MenuItem onSelect={() => desk.remove(id)}>{t(SESSION_COMMANDS.deleteSession.label)}</MenuItem>
    </MenuButton>
  );
}
