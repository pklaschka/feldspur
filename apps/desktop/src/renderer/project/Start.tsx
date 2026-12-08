/**
 * Start of the app while no project is open: the two ways in. Still the bare scaffold; the start with the recently
 * opened projects is built in a later step of stage 2 of the implementation plan (#251).
 */
import { Trans } from "@lingui/react/macro";
import { ErrorNote } from "../errors/index.ts";
import { APP_NAME } from "../i18n/index.ts";
import { Placeholder } from "../ui/index.ts";
import { useProject } from "./useProject.ts";

/** Start page: the ways into a project. */
export function Start() {
  const { open, create, error } = useProject();
  return (
    <Placeholder title={APP_NAME}>
      <span className="flex gap-3">
        <button type="button" className="underline" onClick={open}>
          <Trans>Projekt öffnen…</Trans>
        </button>
        <button type="button" className="underline" onClick={create}>
          <Trans>Neues Projekt…</Trans>
        </button>
      </span>
      {error && <ErrorNote error={error} />}
    </Placeholder>
  );
}
