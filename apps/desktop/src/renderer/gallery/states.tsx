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
    cause: kind === "outside" || kind === "bug" ? "Error: SQLITE_NOTADB: file is not a database" : undefined,
    channel: "project:open",
  });
}

const FAILURE_PARAMS: Record<string, WireError["params"]> = {
  "main/state.cannotOpen": { file: "Zoo 2026.feldspur", problem: "Die Datei ist keine Projektdatei von Feldspur." },
  "main/session.dateFormat": { given: "12.3." },
};

/** Die Meldung allein, je Art des Fehlers einmal. */
function note(code: string, kind: ErrorKind): () => ReactNode {
  return () => (
    <PlatformProvider platform={fakePlatform({ copyText: async () => {} })} queryClient={createQueryClient()}>
      <I18nRoot>
        <main className="mx-auto max-w-xl px-6 py-16">
          <h1 className="sr-only">Meldung</h1>
          <ErrorNote error={failure(code, kind)} />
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
].map(([id, title, code, kind]) => ({ id: `fehler-${id}`, group: "errors", title, render: note(code, kind) }));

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
