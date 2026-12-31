/**
 * Header of a page (DESIGN.md, “Kopf”): what is open, and at the right the tools that are the same everywhere (undo,
 * redo, help). `PageHead` is the plain form for overview and project; a session's header with the rooms' tabs is
 * `SessionHead`.
 */
import { useLingui } from "@lingui/react/macro";
import { useQuery } from "@tanstack/react-query";
import { useParams } from "@tanstack/react-router";
import type { ReactNode } from "react";
import { useCommandInfo } from "../../commands/index.ts";
import { getHistoryQuery, usePlatform } from "../../platform/index.ts";
import { Button, CommandIconButton, Kbd } from "../../ui/index.ts";
import { EDIT_COMMANDS, NAV_COMMANDS } from "../commands.ts";
import { HelpMenu } from "../help/HelpMenu.tsx";
import { OpenWorkButton } from "../openWork/OpenWorkButton.tsx";
import styles from "./PageHead.module.css";

/**
 * Header with a title and, in italics next to it, one line that places it (“4 Einsätze · 07.09. bis 19.09.2026”).
 *
 * @param props.title The page's `h1`.
 * @param props.detail Short line next to the title; left out when there is nothing to say.
 * @param props.action The page's main button, among the tools at the right.
 */
export function PageHead(props: { title: ReactNode; detail?: ReactNode; action?: ReactNode }) {
  return (
    <header className={styles.pageHead}>
      <h1 className={styles.title}>{props.title}</h1>
      {props.detail && <p className={styles.detail}>{props.detail}</p>}
      <HeaderTools action={props.action} />
    </header>
  );
}

/**
 * The tools at the right end of every header, in one order on every page: inside a session “10 offen”
 * (`OpenWorkButton`, the list “Offen”), then undo, redo, search, help (Zuri's choice
 * for the session's header, design screen `zeitachse-uebernommen`; the overview's screen `uebersicht` shows the search
 * first, but the tools stay where the hand expects them, see the shell's README). Undo and redo name in their tooltip
 * the step they would take back or do again; what they do is attached in `History.tsx`, the search in `Frame.tsx`.
 * Inside a session the search button is just “Suchen”; outside one it says that it searches all sessions.
 *
 * @param props.action The page's main button, before the help (“Alle Einsätze ausgeben…” in the overview).
 */
export function HeaderTools(props: { action?: ReactNode }) {
  const { t } = useLingui();
  // Read from the address like the search itself (`Search.tsx`), so both agree on whether a session is open.
  const { sessionId } = useParams({ strict: false });
  const platform = usePlatform();
  const { data: history } = useQuery(getHistoryQuery(platform));
  const searchCommandInfo = useCommandInfo(NAV_COMMANDS.search);
  return (
    <div className={styles.headerTools}>
      {sessionId && <OpenWorkButton sessionId={sessionId} />}
      <CommandIconButton command={EDIT_COMMANDS.undo} icon="undo" detail={history?.undo ?? undefined} />
      <CommandIconButton command={EDIT_COMMANDS.redo} icon="redo" detail={history?.redo ?? undefined} />
      {/* The key is part of the button, not a tooltip: the search is the one tool people look for by its key. */}
      <Button
        size="sm"
        icon="search"
        className={styles.searchButton}
        onClick={searchCommandInfo.run}
        aria-keyshortcuts={searchCommandInfo.ariaKeys}
      >
        {sessionId
          ? searchCommandInfo.label
          : t({
              comment: "Button in the header outside a session: opens the search over all sessions",
              message: "In allen Einsätzen suchen",
            })}
        {searchCommandInfo.keys && <Kbd keys={searchCommandInfo.keyParts} />}
      </Button>
      {props.action}
      <HelpMenu />
    </div>
  );
}
