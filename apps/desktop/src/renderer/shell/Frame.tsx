/**
 * Rahmen eines Einsatzes: links die Leiste mit den fünf Räumen, daneben der gewählte Raum. Jeder Raum hat seine
 * eigene Lade- und Fehlergrenze (über die Route in `router.tsx`), ein Fehler in einem Raum lässt die Leiste stehen.
 * Noch das nackte Gerüst; Leiste, Kopf und Reiter entstehen in Stufe 2 des Umsetzungsplans (#251).
 */
import { Link } from "@tanstack/react-router";
import type { ReactNode } from "react";
import { ROOMS } from "./rooms.ts";

export function Frame(props: { sessionId: string; children: ReactNode }) {
  return (
    <div className="flex h-screen bg-bg text-ink">
      <nav aria-label="Räume" className="flex w-44 flex-col gap-1 bg-rail p-3 text-rail-ink">
        <Link to="/" className="mb-3 text-rail-muted">
          Projekt
        </Link>
        {ROOMS.map((room) => (
          <Link
            key={room.id}
            to="/einsatz/$sessionId/$room"
            params={{ sessionId: props.sessionId, room: room.id }}
            className="rounded px-2 py-1 hover:bg-rail-hover"
            activeProps={{ className: "bg-rail-active", "aria-current": "page" }}
          >
            {room.label}
          </Link>
        ))}
      </nav>
      <main className="min-w-0 flex-1 overflow-auto">{props.children}</main>
    </div>
  );
}
