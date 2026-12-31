/**
 * The menu on a session's row in the bar on the left: what can be done with the session as a whole, as entries that
 * ask the session actions (`SessionActions.tsx`).
 */
import type { FieldSession } from "@feldspur/core";
import { useLingui } from "@lingui/react/macro";
import { useCommandInfo } from "../../commands/index.ts";
import { MenuButton, MenuItem, MenuSeparator } from "../../ui/index.ts";
import { SESSION_COMMANDS } from "../commands.ts";
import { useSessionActions } from "./SessionActions.tsx";

/**
 * The menu on a session's row in the bar on the left (“Mehr zu …”): opens the session's details (“Einsatzdaten…”,
 * with what they hold beside it), renames it or deletes it; a sentence at its bottom says what deleting does. The menu
 * only says what is wanted; the dialogs belong to the session actions (`SessionActionsProvider`).
 *
 * @param props.className Classes for the button, which the bar shows only on the row in use.
 */
export function SessionMenu(props: { session: FieldSession; className?: string }) {
  const { t } = useLingui();
  const sessionActions = useSessionActions();
  const renameCommandInfo = useCommandInfo(SESSION_COMMANDS.renameSession);
  const { id: sessionId, title: sessionTitle } = props.session;
  return (
    <MenuButton
      iconOnly
      variant="rail"
      size="sm"
      align="end"
      className={props.className}
      label={t({
        comment: "Name of the button with three dots next to a session in the bar; {sessionTitle}: the session's name",
        message: `Mehr zu „${sessionTitle}“`,
      })}
      note={t({
        comment: "Sentence at the bottom of a session's menu, below the entry “Einsatz löschen…”",
        message: "Löschen nimmt den Einsatz aus dem Projekt. Die Originaldateien bleiben, wo sie sind.",
      })}
    >
      <MenuItem
        detail={t({
          comment: "Entry “Einsatzdaten…” in a session's menu, at its right edge: what the dialog it opens holds",
          message: "Datum, Ort, Zeitzone",
        })}
        onSelect={() => sessionActions.openDetails(sessionId)}
      >
        {t(SESSION_COMMANDS.sessionDetails.label)}
      </MenuItem>
      <MenuItem
        keys={renameCommandInfo.keyParts}
        ariaKeys={renameCommandInfo.ariaKeys}
        onSelect={() => sessionActions.startRenaming(sessionId)}
      >
        {t({ comment: "Entry in a session's menu: renames the session", message: "Umbenennen" })}
      </MenuItem>
      <MenuSeparator />
      <MenuItem isDestructive onSelect={() => sessionActions.askToDelete(sessionId)}>
        {t(SESSION_COMMANDS.deleteSession.label)}
      </MenuItem>
    </MenuButton>
  );
}
