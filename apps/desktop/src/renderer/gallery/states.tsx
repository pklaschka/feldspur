/**
 * All states of the state gallery. A state shows a building block or the whole app at one place, with a stand-in
 * instead of the main process (`fakePlatform`) and the sample data from `fixtures.ts`. The page (`Index.tsx`) lists
 * them, the check run (`apps/desktop/test/gallery.a11y.ts`) opens each one individually.
 */
import { createMemoryHistory } from "@tanstack/react-router";
import { useEffect, type ReactNode } from "react";
import { fromWire, type ErrorKind, type WireError } from "@feldspur/core/errors";
import type { SessionView } from "../../shared/api.ts";
import { ErrorNote } from "../errors/index.ts";
import { I18nRoot } from "../i18n/index.ts";
import { createQueryClient, fakePlatform, PlatformProvider, type Platform } from "../platform/index.ts";
import { App } from "../shell/index.ts";
import { Placeholder } from "../ui/index.ts";
import { CITATION, PROJECT, RECENT, SESSION_ID, VIEW } from "./fixtures.ts";
import { UI_BASICS } from "./ui-basics.tsx";
import { UI_FIELDS } from "./ui-fields.tsx";
import { UI_DATA } from "./ui-data.tsx";
import { UI_OVERLAYS } from "./ui-overlays.tsx";

/** A building block on its own sits in `main`, so the page has a main area as in the app. */
export interface GalleryState {
  /** Part of the address: `gallery.html?state=<id>`. */
  id: string;
  /** Module the state belongs to; structures the list. */
  group: string;
  title: string;
  render: () => ReactNode;
}

/** What the main process answers in every state unless the state says otherwise. */
const REPLIES: Partial<Platform> = {
  currentProject: async () => PROJECT,
  recentProjects: async () => [...RECENT],
  citationInfo: async () => CITATION,
  historyState: async () => ({ undo: null, redo: null, serial: 0 }),
  getSession: async () => VIEW,
};

/** The whole app at one address, with the replies the main process would give in this state. */
function app(at: string, calls: Partial<Platform> = {}): () => ReactNode {
  return () => (
    <App platform={fakePlatform({ ...REPLIES, ...calls })} history={createMemoryHistory({ initialEntries: [at] })} />
  );
}

/** One step towards a state that only appears after an action: a click, or text typed into a field. */
type Step = { click: string } | { type: string; into: string };

/**
 * A state that only appears after an action: draws `render` and then takes the steps one after the other, each as soon
 * as its element (a CSS selector) is there.
 */
function after(steps: readonly Step[], render: () => ReactNode): () => ReactNode {
  function Acted() {
    useEffect(() => {
      let next = 0;
      const timer = setInterval(() => {
        const step = steps[next];
        if (!step) return clearInterval(timer);
        const target = document.querySelector<HTMLElement>("click" in step ? step.click : step.into);
        if (!target) return;
        next++;
        if ("click" in step) return target.click();
        // React only notices a value that was set the way typing sets it.
        Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")?.set?.call(target, step.type);
        target.dispatchEvent(new Event("input", { bubbles: true }));
      }, 20);
      return () => clearInterval(timer);
    }, []);
    return render();
  }
  return () => <Acted />;
}

/** The search, opened with its button in the header and asked for `query`. */
function searching(at: string, query: string, all = false): () => ReactNode {
  return after(
    [
      { click: 'header button[aria-keyshortcuts="Control+K"], header button[aria-keyshortcuts="Meta+K"]' },
      ...(all ? [{ click: "dialog[data-bare] label:last-of-type input" }] : []),
      { type: query, into: 'dialog[data-bare] [role="combobox"]' },
    ],
    app(at),
  );
}

const HELP_BUTTON = 'header button[aria-haspopup="menu"]';

/** A dialog of the help menu, opened through the menu: `entry` selects the menu entry. */
function helping(at: string, entry: string, more: readonly Step[] = [], calls: Partial<Platform> = {}) {
  return after([{ click: HELP_BUTTON }, { click: `header [role="menu"] ${entry}` }, ...more], app(at, calls));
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
  ["input", "Input does not fit (input)", "main/session.dateFormat", "input"] as const,
  ["busy", "Something else is running (busy)", "main/ipc/sessions.deleteWhileImport", "busy"] as const,
  ["state", "Does not fit the current state (state)", "main/edits.placementChanged", "state"] as const,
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
    id: "ui-placeholder",
    group: "ui",
    title: "Placeholder",
    render: () => (
      <main>
        <Placeholder title="Zeitachse">Hier entsteht die Zeitachse.</Placeholder>
      </main>
    ),
  },
  ...UI_BASICS,
  ...UI_FIELDS,
  ...UI_OVERLAYS,
  ...UI_DATA,
  ...ERROR_STATES,
  COLLECTED_STATE,
  {
    id: "start-without-project",
    group: "project",
    title: "Start without project",
    render: app("/", { currentProject: async () => null }),
  },
  { id: "overview", group: "project", title: "Overview of a project with three sessions", render: app("/overview") },
  {
    id: "overview-empty",
    group: "project",
    title: "Overview of a project without sessions",
    render: app("/overview", { currentProject: async () => ({ ...PROJECT, sessions: [] }) }),
  },
  { id: "project-settings", group: "project", title: "“Projekt und Datensatz”", render: app("/project") },
  {
    id: "project-open-failed",
    group: "shell",
    title: "Another project cannot be opened",
    render: after(
      // “Projekt öffnen…”: the first entry after the recent projects
      [{ click: '.shell-rail hr + [role="menuitem"]' }],
      app("/overview", { openProject: () => Promise.reject(failure("main/state.cannotOpen", "outside")) }),
    ),
  },
  {
    id: "history-steps",
    group: "shell",
    title: "Undo and redo name their step",
    render: app(`/session/${SESSION_ID}/timeline`, {
      historyState: async () => ({ undo: "Anker gesetzt: V-01", redo: "Notiz gelöscht", serial: 4 }),
    }),
  },
  {
    id: "history-undone",
    group: "shell",
    title: "Message after undo, with “Wiederholen” and “Zeigen”",
    render: after(
      [{ click: 'button[aria-description="Notiz gelöscht"]' }],
      app(`/session/${SESSION_ID}/timeline`, {
        historyState: async () => ({ undo: "Notiz gelöscht", redo: null, serial: 4 }),
        undo: async () => ({
          label: "Notiz gelöscht",
          project: PROJECT,
          view: VIEW,
          target: { kind: "note", sourceId: "a1", atMs: 61_000 },
        }),
      }),
    ),
  },
  {
    id: "search-hits",
    group: "shell",
    title: "Search: hits in all sessions",
    render: searching(`/session/${SESSION_ID}/transcription`, "feuerwehr", true),
  },
  {
    id: "search-nothing",
    group: "shell",
    title: "Search: nothing found in this session",
    render: searching(`/session/${SESSION_ID}/transcription`, "Fütterung"),
  },
  {
    id: "search-empty",
    group: "shell",
    title: "Search: just opened, from the overview",
    render: searching("/overview", ""),
  },
  {
    id: "help-menu",
    group: "shell",
    title: "Help menu: manual, all keys, language, citation",
    render: after([{ click: HELP_BUTTON }], app(`/session/${SESSION_ID}/timeline`)),
  },
  {
    id: "help-keys",
    group: "shell",
    title: "All keys (F1)",
    render: helping(`/session/${SESSION_ID}/timeline`, '[aria-keyshortcuts="F1"]'),
  },
  {
    id: "cite",
    group: "shell",
    title: "Cite Feldspur: with the DOI for all versions",
    render: helping("/overview", "> button:last-child"),
  },
  {
    id: "cite-found",
    group: "shell",
    title: "Cite Feldspur: DOI of this version looked up",
    render: helping("/overview", "> button:last-child", [], {
      citationInfo: async () => ({
        ...CITATION,
        versionDoi: {
          doi: "10.5281/zenodo.24290000",
          url: "https://zenodo.org/records/24290000",
          checkedAt: "2026-12-08T09:00:00",
        },
      }),
    }),
  },
  {
    id: "cite-offline",
    group: "shell",
    title: "Cite Feldspur: Zenodo cannot be reached",
    render: helping("/overview", "> button:last-child", [{ click: 'dialog[open] [data-action="lookup"]' }], {
      lookupCitationDoi: async () => ({ state: "offline" }),
    }),
  },
  {
    id: "session-unknown",
    group: "shell",
    title: "Address with a session that does not exist",
    render: app("/session/gone/material"),
  },
  {
    id: "start-loading",
    group: "shell",
    title: "Project still loading",
    render: app("/", { currentProject: () => new Promise(() => {}) }),
  },
  {
    id: "start-error",
    group: "shell",
    title: "Project cannot be read",
    render: app("/", { currentProject: () => Promise.reject(failure("main/state.cannotOpen", "outside")) }),
  },
  { id: "room-unknown", group: "shell", title: "Address without room", render: app(`/session/${SESSION_ID}/basement`) },
  ...Object.entries(ROOM_TITLES).map(([room, title]) => ({
    id: `room-${room}`,
    group: `rooms/${room}`,
    title: `Room “${title}” in the frame`,
    render: app(`/session/${SESSION_ID}/${room}`),
  })),
];
