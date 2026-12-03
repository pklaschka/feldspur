/**
 * All states of the state gallery. A state shows a building block or the whole app at one place, with a stand-in
 * instead of the main process (`fakePlatform`) and the sample data from `fixtures.ts`. The page (`Index.tsx`) lists
 * them, the check run (`apps/desktop/test/gallery.a11y.ts`) opens each one individually.
 */
import { createMemoryHistory } from "@tanstack/react-router";
import type { ReactNode } from "react";
import { fromWire, type ErrorKind, type WireError } from "@feldspur/core/errors";
import { ErrorNote } from "../errors/index.ts";
import { I18nRoot } from "../i18n/index.ts";
import { createQueryClient, fakePlatform, PlatformProvider, type Platform } from "../platform/index.ts";
import { App } from "../shell/index.ts";
import { Placeholder } from "../ui/index.ts";
import { PROJECT, SESSION_ID } from "./fixtures.ts";

/** A building block on its own sits in `main`, so the page has a main area as in the app. */
export interface GalleryState {
  /** Part of the address: `gallery.html?state=<id>`. */
  id: string;
  /** Module the state belongs to; structures the list. */
  group: string;
  title: string;
  render: () => ReactNode;
}

/** The whole app at one address, with the replies the main process would give in this state. */
function app(at: string, calls: Partial<Platform> = { currentProject: async () => PROJECT }): () => ReactNode {
  return () => <App platform={fakePlatform(calls)} history={createMemoryHistory({ initialEntries: [at] })} />;
}

/** An error as it arrives from the main process (`platform/bridge.ts`). */
function failure(code: string, kind: ErrorKind, params: WireError["params"] = FAILURE_PARAMS[code] ?? {}) {
  return fromWire({
    code,
    origin: code.split(".")[0]!,
    kind,
    params,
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
function collected() {
  const part = (fileName: string, code: string, message: string): WireError => ({
    code: "media/import.fileUnreadable",
    origin: "media/import",
    kind: "outside",
    params: { fileName },
    message: `media/import.fileUnreadable ${JSON.stringify({ fileName })}`,
    cause: { name: "Error", message: `${code}: ${message}`, code },
  });
  return fromWire({
    code: "main/ipc/sessions.filesSkipped",
    origin: "main/ipc/sessions",
    kind: "outside",
    params: { count: 3, total: 40 },
    message: 'main/ipc/sessions.filesSkipped {"count":3,"total":40} [3 Einzelfehler]',
    channel: "session:import",
    errors: [
      part("ZOOM0007.WAV", "EACCES", "permission denied"),
      part("PXL_20261114_101530.mp4", "EIO", "i/o error, read"),
      part("Tagebuch-S12.jpg", "ENOENT", "no such file or directory"),
    ],
  });
}

const FAILURE_PARAMS: Record<string, WireError["params"]> = {
  "main/state.cannotOpen": { file: "Zoo 2026.feldspur", problem: "Die Datei ist keine Projektdatei von Feldspur." },
  "main/session.dateFormat": { given: "12.3." },
};

/** The message on its own, once per kind of error. */
function note(code: string, kind: ErrorKind, error: () => unknown = () => failure(code, kind)): () => ReactNode {
  return () => (
    <PlatformProvider platform={fakePlatform({ copyText: async () => {} })} queryClient={createQueryClient()}>
      <I18nRoot>
        <main className="mx-auto max-w-xl px-6 py-16">
          <h1 className="sr-only">Meldung</h1>
          <ErrorNote error={error()} />
        </main>
      </I18nRoot>
    </PlatformProvider>
  );
}

const ERROR_STATES: readonly GalleryState[] = [
  ["eingabe", "Eingabe passt nicht (input)", "main/session.dateFormat", "input"] as const,
  ["belegt", "Etwas anderes läuft (busy)", "main/ipc/sessions.deleteWhileImport", "busy"] as const,
  ["stand", "Passt nicht zum Stand (state)", "main/edits.placementChanged", "state"] as const,
  ["fehlt", "Nicht mehr da (missing)", "core/db.notFound", "missing"] as const,
  ["umgebung", "Umgebung spielt nicht mit (outside)", "main/state.cannotOpen", "outside"] as const,
  ["unerwartet", "Unerwartet (bug)", "unexpected", "bug"] as const,
].map(([id, title, code, kind]): GalleryState => ({
  id: `fehler-${id}`,
  group: "errors",
  title,
  render: note(code, kind),
}));

const COLLECTED_STATE: GalleryState = {
  id: "fehler-sammel",
  group: "errors",
  title: "Sammelfehler mit Einzelfehlern",
  render: note("main/ipc/sessions.filesSkipped", "outside", collected),
};

const ROOM_TITLES = {
  material: "Material",
  timeline: "Zeitachse",
  transcription: "Transkription",
  preview: "Vorschau",
  output: "Ausgabe",
};

/** All states of the gallery in the order of the overview. */
export const STATES: readonly GalleryState[] = [
  {
    id: "ui-platzhalter",
    group: "ui",
    title: "Platzhalter",
    render: () => (
      <main>
        <Placeholder title="Zeitachse">Hier entsteht die Zeitachse.</Placeholder>
      </main>
    ),
  },
  ...ERROR_STATES,
  COLLECTED_STATE,
  {
    id: "start-ohne-projekt",
    group: "project",
    title: "Start ohne Projekt",
    render: app("/", { currentProject: async () => null }),
  },
  { id: "start-mit-projekt", group: "project", title: "Start mit Projekt und drei Einsätzen", render: app("/") },
  {
    id: "start-laedt",
    group: "shell",
    title: "Projekt lädt noch",
    render: app("/", { currentProject: () => new Promise(() => {}) }),
  },
  {
    id: "start-fehler",
    group: "shell",
    title: "Projekt lässt sich nicht lesen",
    render: app("/", { currentProject: () => Promise.reject(failure("main/state.cannotOpen", "outside")) }),
  },
  { id: "raum-unbekannt", group: "shell", title: "Adresse ohne Raum", render: app(`/einsatz/${SESSION_ID}/keller`) },
  ...Object.entries(ROOM_TITLES).map(([room, title]) => ({
    id: `raum-${room}`,
    group: `rooms/${room}`,
    title: `Raum „${title}“ im Gerüst`,
    render: app(`/einsatz/${SESSION_ID}/${room}`),
  })),
];
