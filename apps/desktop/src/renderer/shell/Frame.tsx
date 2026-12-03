/**
 * Frame of a session: on the left the bar with the five rooms, next to it the chosen room. Each room has its own
 * loading and error boundary (via the route in `router.tsx`); an error in a room leaves the bar standing. Still the
 * bare scaffold; bar, header and tabs are built in stage 2 of the implementation plan (#251).
 */
import { Trans, useLingui } from "@lingui/react/macro";
import { Link, useNavigate } from "@tanstack/react-router";
import type { ReactNode } from "react";
import { useCommand, useCommandInfo, type Command } from "../commands/index.ts";
import { ROOM_COMMANDS } from "./commands.ts";
import { LanguageSwitch } from "./LanguageSwitch.tsx";
import { ROOMS } from "./rooms.ts";

/** Bar with the session's five rooms and next to it the content (`children`). */
export function Frame(props: { sessionId: string; children: ReactNode }) {
  const { t } = useLingui();
  return (
    <div className="flex h-screen bg-bg text-ink">
      <nav
        aria-label={t({ comment: "Name of the bar on the left with the five rooms of a session", message: "Räume" })}
        className="flex w-44 flex-col gap-1 bg-rail p-3 text-rail-ink"
      >
        <Link to="/" className="mb-3 text-rail-muted">
          <Trans comment="Link in the bar on the left, leads to the project overview">Projekt</Trans>
        </Link>
        {ROOMS.map((room) => (
          <RoomLink
            key={room.id}
            sessionId={props.sessionId}
            room={room.id}
            command={ROOM_COMMANDS[`room.${room.id}`]!}
          />
        ))}
        <LanguageSwitch />
      </nav>
      <main className="min-w-0 flex-1 overflow-auto">{props.children}</main>
    </div>
  );
}

/** A room in the bar. Click and key go through the same command; the key is shown to the right of the name. */
function RoomLink(props: { sessionId: string; room: string; command: Command }) {
  const navigate = useNavigate();
  const target = { to: "/session/$sessionId/$room", params: { sessionId: props.sessionId, room: props.room } } as const;
  useCommand(props.command, () => void navigate(target));
  const info = useCommandInfo(props.command);
  return (
    <Link
      {...target}
      aria-keyshortcuts={info.ariaKeys}
      className="flex justify-between gap-2 rounded px-2 py-1 hover:bg-rail-hover"
      activeProps={{ className: "bg-rail-active", "aria-current": "page" }}
    >
      {info.label}
      <kbd aria-hidden="true" className="text-rail-muted">
        {info.keys}
      </kbd>
    </Link>
  );
}
