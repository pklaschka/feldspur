/**
 * States of the gallery for error messages: the message on its own, once per kind of error, and an aggregate error.
 * `failure` builds an error as it arrives from the main process, for states of the app in which something fails.
 */
import type { ReactNode } from "react";
import { restoreFromWire, type ErrorKind, type WireError } from "@feldspur/core/errors";
import { ErrorNote } from "../errors/index.ts";
import { createQueryClient, createFakePlatform, PlatformProvider } from "../platform/index.ts";
import { Lone } from "./stage/index.ts";
import type { GalleryState } from "./states.tsx";

/**
 * A made-up error for a gallery state, built exactly like an error the main process sends to the window
 * (`restoreFromWire`, as in `platform/bridge.ts`), so it shows with the same text, hint and details as in the app.
 *
 * @param code The error's code, such as `main/state.cannotOpen`; it picks the text.
 * @param kind What kind of error it is; `outside` and `bug` get a cause chain for the details.
 * @param params Values for the text; without them the example values for this code (`FAILURE_PARAMS`).
 */
export function createFailure(
  code: string,
  kind: ErrorKind,
  params: WireError["errorParams"] = getExampleParams(code),
) {
  return restoreFromWire({
    code,
    origin: code.split(".")[0]!,
    kind,
    errorParams: params,
    message: `${code} ${JSON.stringify(params)}`,
    stack: "FeldspurError: Beispiel\n    at openStore (state.ts:115)\n    at handle (ipc/handle.ts:20)",
    cause: kind === "outside" || kind === "bug" ? EXAMPLE_CAUSE : undefined,
    channel: "project:open",
  });
}

/** Cause chain with two links, as it arises for instance when opening a foreign file. */
const EXAMPLE_CAUSE = {
  name: "SqliteError",
  message: "file is not a database",
  code: "SQLITE_NOTADB",
  stack: "SqliteError: file is not a database\n    at Database.prepare (better-sqlite3)",
  cause: { name: "Error", message: "EIO: i/o error, read", code: "EIO" },
};

/** An aggregate error after collecting: three of 40 files could not be read, each with its own cause. */
function createCollectedError() {
  const createPartError = (fileName: string, code: string, message: string): WireError => ({
    code: "media/import.fileUnreadable",
    origin: "media/import",
    kind: "outside",
    errorParams: { fileName },
    message: `media/import.fileUnreadable ${JSON.stringify({ fileName })}`,
    cause: { name: "Error", message: `${code}: ${message}`, code },
  });
  return restoreFromWire({
    code: "main/ipc/sessions.filesSkipped",
    origin: "main/ipc/sessions",
    kind: "outside",
    errorParams: { count: 3, total: 40 },
    message: 'main/ipc/sessions.filesSkipped {"count":3,"total":40} [3 Einzelfehler]',
    channel: "session:import",
    errors: [
      createPartError("ZOOM0007.WAV", "EACCES", "permission denied"),
      createPartError("PXL_20261114_101530.mp4", "EIO", "i/o error, read"),
      createPartError("Tagebuch-S12.jpg", "ENOENT", "no such file or directory"),
    ],
  });
}

/** Example values for the texts of the codes whose text needs some; the gallery shows them filled in. */
const FAILURE_PARAMS = {
  "main/state.cannotOpen": { file: "Zoo 2026.feldspur", problem: "notFeldspur" },
  "main/session.dateFormat": { given: "12.3." },
} as const satisfies Record<string, WireError["errorParams"]>;

/** The example values for a code, or none. */
function getExampleParams(code: string): WireError["errorParams"] {
  const table: Readonly<Record<string, WireError["errorParams"]>> = FAILURE_PARAMS;
  return (Object.hasOwn(table, code) && table[code]) || {};
}

/**
 * How a gallery state draws one error: the message (`ErrorNote`) alone on an otherwise empty page.
 *
 * @param error Builds the error to show; without it a single error from `failure(code, kind)`.
 */
function note(code: string, kind: ErrorKind, error: () => unknown = () => createFailure(code, kind)): () => ReactNode {
  return () => (
    <PlatformProvider platform={createFakePlatform({ copyText: async () => {} })} queryClient={createQueryClient()}>
      <Lone>
        <ErrorNote error={error()} />
      </Lone>
    </PlatformProvider>
  );
}

/** One gallery state per kind of error, each with a code whose text is typical for that kind. */
const ERROR_KIND_STATES: readonly GalleryState[] = [
  ["input", "Input does not fit (input)", "main/session.dateFormat", "input"] as const,
  ["busy", "Something else is running (busy)", "main/ipc/sessions.deleteWhileImport", "busy"] as const,
  ["state", "Does not fit the current state (state)", "main/decisions.placementChanged", "state"] as const,
  ["missing", "No longer there (missing)", "core/db.notFound", "missing"] as const,
  ["outside", "Environment does not cooperate (outside)", "main/state.cannotOpen", "outside"] as const,
  ["bug", "Unexpected (bug)", "unexpected", "bug"] as const,
].map(([id, title, code, kind]): GalleryState => ({
  id: `error-${id}`,
  group: "errors",
  title,
  render: note(code, kind),
}));

const COLLECTED_STATE: GalleryState = {
  id: "error-aggregate",
  group: "errors",
  title: "Aggregate error with single errors",
  render: note("main/ipc/sessions.filesSkipped", "outside", createCollectedError),
};

/**
 * The gallery states for error messages: one per kind of error (as `ErrorNote` shows it) and one for an error that
 * collects several (for instance files that could not be read).
 */
export const ERROR_STATES: readonly GalleryState[] = [...ERROR_KIND_STATES, COLLECTED_STATE];
