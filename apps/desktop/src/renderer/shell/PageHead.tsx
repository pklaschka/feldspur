/**
 * Header of a page (DESIGN.md, “Kopf”): what is open, and at the right the tools that are the same everywhere (undo,
 * redo, help). `PageHead` is the plain form for overview and project; a session's header with the rooms' tabs is
 * `SessionHead`.
 */
import type { ReactNode } from "react";
import { CommandIconButton } from "../ui/index.ts";
import { EDIT_COMMANDS } from "./commands.ts";
import { HelpMenu } from "./HelpMenu.tsx";

/** The tools at the right end of every header, in the same order everywhere. */
export function HeadTools() {
  return (
    <div className="ml-auto flex flex-none items-center gap-1.5">
      <CommandIconButton command={EDIT_COMMANDS.undo} icon="undo" />
      <CommandIconButton command={EDIT_COMMANDS.redo} icon="redo" />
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
      {props.detail && <p className="min-w-0 truncate font-serif text-[15px] text-muted italic">{props.detail}</p>}
      <HeadTools />
    </header>
  );
}
