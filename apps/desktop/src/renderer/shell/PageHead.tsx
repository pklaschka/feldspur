/**
 * Header of a page (DESIGN.md, “Kopf”): what is open, and at the right the tools that are the same everywhere (undo,
 * redo, help). `PageHead` is the plain form for overview and project; a session's header with the rooms' tabs is
 * `SessionHead`.
 */
import { useLingui } from "@lingui/react/macro";
import { useQuery } from "@tanstack/react-query";
import { useParams } from "@tanstack/react-router";
import type { ReactNode } from "react";
import { useCommandInfo } from "../commands/index.ts";
import { historyQuery, usePlatform } from "../platform/index.ts";
import { Button, CommandIconButton, Kbd } from "../ui/index.ts";
import { EDIT_COMMANDS, NAV_COMMANDS } from "./commands.ts";
import { HelpMenu } from "./HelpMenu.tsx";

/**
 * The tools at the right end of every header, in the same order everywhere. Undo and redo name in their tooltip the
 * step they would take back or do again; what they do is attached in `History.tsx`, the search in `Frame.tsx`.
 * Inside a session the search button is just “Suchen”; outside one it says that it searches all sessions.
 */
export function HeadTools() {
  const { t } = useLingui();
  // Read from the address like the search itself (`Search.tsx`), so both agree on whether a session is open.
  const { sessionId } = useParams({ strict: false });
  const platform = usePlatform();
  const { data: history } = useQuery(historyQuery(platform));
  const search = useCommandInfo(NAV_COMMANDS.search);
  return (
    <div className="ml-auto flex flex-none items-center gap-1.5">
      {/* The key is part of the button, not a tooltip: the search is the one tool people look for by its key. */}
      <Button size="sm" icon="search" className="mr-1" onClick={search.run} aria-keyshortcuts={search.ariaKeys}>
        {sessionId
          ? search.label
          : t({
              comment: "Button in the header outside a session: opens the search over all sessions",
              message: "In allen Einsätzen suchen",
            })}
        {search.keys && <Kbd className="ml-1">{search.keys}</Kbd>}
      </Button>
      <CommandIconButton command={EDIT_COMMANDS.undo} icon="undo" detail={history?.undo ?? undefined} />
      <CommandIconButton command={EDIT_COMMANDS.redo} icon="redo" detail={history?.redo ?? undefined} />
      <HelpMenu />
    </div>
  );
}

/**
 * Header with a title and, in italics next to it, one line that places it (“4 Einsätze · 07.09. bis 19.09.2026”).
 *
 * @param props.title The page's `h1`.
 * @param props.detail Short line next to the title; left out when there is nothing to say.
 */
export function PageHead(props: { title: ReactNode; detail?: ReactNode }) {
  return (
    <header className="flex min-h-[69px] flex-none items-center gap-3 border-b border-line bg-panel px-6 py-3">
      <h1 className="min-w-0 truncate text-[22px] leading-tight font-semibold">{props.title}</h1>
      {props.detail && (
        <p className="min-w-0 shrink-[10] truncate font-serif text-[15px] text-muted italic">{props.detail}</p>
      )}
      <HeadTools />
    </header>
  );
}
