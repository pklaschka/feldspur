import { Plural, Trans } from "@lingui/react/macro";
import { useId, useRef, useState } from "react";
import { useCommand, useCommandInfo } from "../../commands/index.ts";
import { Button, getInvokerProps, Kbd } from "../../ui/index.ts";
import { NAV_COMMANDS } from "../commands.ts";
import { OpenWorkSheet } from "./OpenWorkSheet.tsx";
import { useOpenWork } from "./useOpenWork.ts";
import styles from "./OpenWorkButton.module.css";

/**
 * The button “10 offen” in the header of a session, before undo (design `zeitachse-offen`): how much is still to be
 * done in the session, in the tone of a warning, or “Nichts offen” with a tick. It and F6 open the list “Offen”
 * (`OpenWorkSheet`) below it; the button stays dark while the list is open. Until the session's view is in the
 * cache, there is no button.
 */
export function OpenWorkButton(props: { sessionId: string }) {
  const sheetId = useId();
  const sheet = useRef<HTMLDialogElement>(null);
  const [isSheetOpen, setIsSheetOpen] = useState(false);
  const commandInfo = useCommandInfo(NAV_COMMANDS.toggleOpenWorkSheet);
  useCommand(NAV_COMMANDS.toggleOpenWorkSheet, () => sheet.current?.togglePopover());
  const openWorkOfSession = useOpenWork(props.sessionId);
  if (!openWorkOfSession) return null;
  const { openCount } = openWorkOfSession;
  return (
    <>
      <Button
        size="sm"
        variant={openCount > 0 ? "attention" : "default"}
        icon={openCount > 0 ? "list" : "check"}
        className={styles.openWorkButton}
        data-nothing-open={openCount === 0 || undefined}
        aria-expanded={isSheetOpen}
        aria-keyshortcuts={commandInfo.ariaKeys}
        tooltip={
          <>
            {commandInfo.label}
            {commandInfo.keys && (
              <>
                {" "}
                <Kbd keys={commandInfo.keyParts} />
              </>
            )}
          </>
        }
        {...getInvokerProps(sheetId, "toggle-popover")}
      >
        {openCount > 0 ? (
          <Plural
            comment="Button in the header of a session: how many things are still to be done; opens the list “Offen”"
            value={openCount}
            one="# offen"
            other="# offen"
          />
        ) : (
          <Trans comment="Button in the header of a session when nothing is left to do; opens the list “Offen”">
            Nichts offen
          </Trans>
        )}
      </Button>
      <OpenWorkSheet ref={sheet} id={sheetId} openWorkOfSession={openWorkOfSession} onToggle={setIsSheetOpen} />
    </>
  );
}
