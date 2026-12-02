/**
 * Rahmen eines Einsatzes: links die Leiste mit den fünf Räumen, daneben der gewählte Raum. Jeder Raum hat seine
 * eigene Lade- und Fehlergrenze (über die Route in `router.tsx`), ein Fehler in einem Raum lässt die Leiste stehen.
 * Noch das nackte Gerüst; Leiste, Kopf und Reiter entstehen in Stufe 2 des Umsetzungsplans (#251).
 */
import { Trans, useLingui } from "@lingui/react/macro";
import { Link, useNavigate } from "@tanstack/react-router";
import type { ReactNode } from "react";
import { useCommand, useCommandInfo, type Command } from "../commands/index.ts";
import { ROOM_COMMANDS } from "./commands.ts";
import { LanguageSwitch } from "./LanguageSwitch.tsx";
import { ROOMS } from "./rooms.ts";

/** Leiste mit den fünf Räumen des Einsatzes und daneben der Inhalt (`children`). */
export function Frame(props: { sessionId: string; children: ReactNode }) {
  const { t } = useLingui();
  return (
    <div className="flex h-screen bg-bg text-ink">
      <nav
        aria-label={t({ comment: "Name der Leiste links mit den fünf Räumen eines Einsatzes", message: "Räume" })}
        className="flex w-44 flex-col gap-1 bg-rail p-3 text-rail-ink"
      >
        <Link to="/" className="mb-3 text-rail-muted">
          <Trans comment="Verweis in der Leiste links, führt zur Übersicht des Projekts">Projekt</Trans>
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

/** Ein Raum in der Leiste. Klick und Taste führen über denselben Befehl; die Taste steht rechts neben dem Namen. */
function RoomLink(props: { sessionId: string; room: string; command: Command }) {
  const navigate = useNavigate();
  const target = { to: "/einsatz/$sessionId/$room", params: { sessionId: props.sessionId, room: props.room } } as const;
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
