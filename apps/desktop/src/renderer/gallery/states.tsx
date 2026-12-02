/**
 * Alle Zustände der Zustandsgalerie. Ein Zustand zeigt einen Baustein oder die ganze App an einer Stelle, mit
 * einer Attrappe statt des Hauptprozesses (`fakePlatform`) und den Beispieldaten aus `fixtures.ts`. Die Seite
 * (`Index.tsx`) listet sie, der Prüflauf (`apps/desktop/test/gallery.a11y.ts`) öffnet jeden einzeln.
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

/** Ein Baustein allein steht in `main`, damit die Seite wie in der App einen Hauptbereich hat. */
export interface GalleryState {
  /** Teil der Adresse: `gallery.html?state=<id>`. */
  id: string;
  /** Modul, zu dem der Zustand gehört; gliedert die Liste. */
  group: string;
  title: string;
  render: () => ReactNode;
}

/** Die ganze App an einer Adresse, mit den Antworten, die der Hauptprozess in diesem Zustand gäbe. */
function app(at: string, calls: Partial<Platform> = { currentProject: async () => PROJECT }): () => ReactNode {
  return () => <App platform={fakePlatform(calls)} history={createMemoryHistory({ initialEntries: [at] })} />;
}

/** Ein Fehler, wie er aus dem Hauptprozess ankommt (`platform/bridge.ts`). */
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

/** Ursachenkette mit zwei Gliedern, wie sie etwa beim Öffnen einer fremden Datei entsteht. */
const EXAMPLE_CAUSE = {
  name: "SqliteError",
  message: "file is not a database",
  code: "SQLITE_NOTADB",
  stack: "SqliteError: file is not a database\n    at Database.prepare (better-sqlite3)",
  cause: { name: "Error", message: "EIO: i/o error, read", code: "EIO" },
};

/** Ein Sammelfehler nach dem Einsammeln: drei von 40 Dateien ließen sich nicht lesen, je mit eigener Ursache. */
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

/** Die Meldung allein, je Art des Fehlers einmal. */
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

/** Alle Zustände der Galerie in der Reihenfolge der Übersicht. */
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
