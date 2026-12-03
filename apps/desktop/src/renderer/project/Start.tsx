/**
 * Start of the app: without a project the two ways in, with a project the list of its sessions. Still the bare
 * scaffold; start, overview and dataset details are built in stage 2 of the implementation plan (#251).
 */
import { Trans } from "@lingui/react/macro";
import { Link } from "@tanstack/react-router";
import { ErrorNote } from "../errors/index.ts";
import { APP_NAME } from "../i18n/index.ts";
import { Placeholder } from "../ui/index.ts";
import { useProject } from "./useProject.ts";

/** Start page: ways into a project and, if one is open, its sessions. */
export function Start() {
  const { project, open, create, error } = useProject();
  return (
    <Placeholder title={project ? project.name : APP_NAME}>
      <span className="flex gap-3">
        <button type="button" className="underline" onClick={open}>
          <Trans>Projekt öffnen…</Trans>
        </button>
        <button type="button" className="underline" onClick={create}>
          <Trans>Neues Projekt…</Trans>
        </button>
      </span>
      {error && <ErrorNote error={error} />}
      {project && (
        <ul className="mt-4 flex flex-col gap-1">
          {project.sessions.map((s) => (
            <li key={s.id}>
              <Link className="underline" to="/session/$sessionId/$room" params={{ sessionId: s.id, room: "material" }}>
                {s.title}
              </Link>
            </li>
          ))}
        </ul>
      )}
    </Placeholder>
  );
}
