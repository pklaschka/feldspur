/**
 * Start der App: ohne Projekt die beiden Wege hinein, mit Projekt die Liste seiner Einsätze. Noch das nackte
 * Gerüst; Start, Übersicht und Angaben zum Datensatz entstehen in Stufe 2 des Umsetzungsplans (#251).
 */
import { Link } from "@tanstack/react-router";
import { Placeholder } from "../ui/index.ts";
import { useProject } from "./useProject.ts";

export function Start() {
  const { project, open, create, error } = useProject();
  return (
    <Placeholder title={project ? project.name : "Feldspur"}>
      <span className="flex gap-3">
        <button type="button" className="underline" onClick={open}>
          Projekt öffnen…
        </button>
        <button type="button" className="underline" onClick={create}>
          Neues Projekt…
        </button>
      </span>
      {error && <span role="alert">{error.message}</span>}
      {project && (
        <ul className="mt-4 flex flex-col gap-1">
          {project.sessions.map((s) => (
            <li key={s.id}>
              <Link className="underline" to="/einsatz/$sessionId/$room" params={{ sessionId: s.id, room: "material" }}>
                {s.title}
              </Link>
            </li>
          ))}
        </ul>
      )}
    </Placeholder>
  );
}
