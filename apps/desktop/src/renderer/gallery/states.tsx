/**
 * All states of the state gallery. A state shows a building block or the whole app at one place, with a stand-in
 * instead of the main process (`createFakePlatform`) and the sample data from `fixtures.ts`. The page (`Index.tsx`)
 * lists them, the check run (`apps/desktop/test/gallery.a11y.ts`) opens each one individually.
 */
import type { ReactNode } from "react";
import type { Platform } from "../platform/index.ts";
import { showAfterSteps, showApp, type GalleryStep } from "./acting.tsx";
import { Placeholder } from "../ui/index.ts";
import { ERROR_STATES, createFailure } from "./errors.tsx";
import { CITATION, PROJECT, SESSION_ID, SESSION_VIEW } from "./fixtures.ts";
import { MATERIAL_STATES } from "./material/material.tsx";
import { MONTAGE_OVERLAY_STATES } from "./preview/montage-overlay.tsx";
import { EXPORT_GALLERY_STATES } from "./export/export-room.tsx";
import { PREVIEW_ROOM_STATES } from "./preview/preview-room.tsx";
import { TIMELINE_STATES } from "./timeline/timeline.tsx";
import { PROJECT_ORIGINALS_STATES } from "./project/project-originals.tsx";
import { PROJECT_NARROW_WINDOW_STATES } from "./project/project-narrow-window.tsx";
import { PROJECT_EXPORT_GALLERY_STATES } from "./project/project-export.tsx";
import { RESEARCHER_STATES } from "./project/researchers.tsx";
import { DATE_AWAITING_STATES } from "./project/date-awaiting.tsx";
import { SESSION_STATES } from "./project/sessions.tsx";
import { TRANSCRIPTION_ROOM_STATES } from "./transcription/transcription-room.tsx";
import { TRANSCRIPTION_LIST_STATES } from "./transcription/transcription-list.tsx";
import { TRANSCRIPTION_RECORDING_STATES } from "./transcription/transcription-recording.tsx";
import { TRANSCRIPTION_TRANSCRIPT_STATES } from "./transcription/transcription-transcript.tsx";
import { TRANSCRIPTION_IMPORT_STATES } from "./transcription/transcription-import.tsx";
import { TRANSCRIPTION_NOTES_STATES } from "./transcription/transcription-notes.tsx";
import { TRANSCRIPTION_DIARY_STATES } from "./transcription/transcription-diary.tsx";
import { TRANSCRIPTION_CONTEXT_STATES } from "./transcription/transcription-context.tsx";
import { TRANSCRIPTION_PHOTO_STATES } from "./transcription/transcription-photo.tsx";
import { UI_BASICS } from "./ui/ui-basics.tsx";
import { UI_CHOICES } from "./ui/ui-choices.tsx";
import { UI_FIELDS } from "./ui/ui-fields.tsx";
import { UI_DATA } from "./ui/ui-data.tsx";
import { UI_OVERLAYS } from "./ui/ui-overlays.tsx";
import { UNSAVED_CHANGES_STATES } from "./unsaved-changes.tsx";

/** A building block on its own sits in `main`, so the page has a main area as in the app. */
export interface GalleryState {
  /** Part of the address: `gallery.html?state=<id>`. */
  id: string;
  /** Module the state belongs to; structures the list. */
  group: string;
  title: string;
  /**
   * The screen of the approved design this state implements: `docs/redesign/entwurf/mock.html?s=<design>`. The check
   * run with `FELDSPUR_DESIGN_COMPARE` puts both side by side; layout and controls must match (see AGENTS.md).
   */
  design?: string;
  /**
   * The state is the loading placeholder “Lädt …” itself, because its data never comes. The check run then waits for
   * the placeholder; in every other state it waits for it to go, and reports one that stays.
   */
  showsLoadingPlaceholder?: boolean;
  render: () => ReactNode;
}

const HELP_BUTTON_SELECTOR = 'header button[aria-haspopup="menu"]';

// The room “Vorschau” is not among them: it needs the main process's preview, so `preview-room.tsx` shows it.
const ROOM_TITLES = {
  material: "Material",
  timeline: "Zeitachse",
  transcription: "Transkription",
  export: "Ausgabe",
};

/** The design screen of each room as it opens. */
const ROOM_DESIGNS: Record<keyof typeof ROOM_TITLES, string> = {
  material: "material",
  timeline: "zeitachse",
  transcription: "text-mitschreiben",
  export: "ordner",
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
  ...UI_CHOICES,
  ...UI_FIELDS,
  ...UI_OVERLAYS,
  ...UI_DATA,
  ...ERROR_STATES,
  {
    id: "start-without-project",
    design: "start",
    group: "project",
    title: "Start with recently opened projects, one of them gone",
    render: showApp("/", { getCurrentProject: async () => null }),
  },
  {
    id: "start-first-time",
    design: "start-leer",
    group: "project",
    title: "Start the very first time: no project opened yet",
    render: showApp("/", { getCurrentProject: async () => null, getRecentProjects: async () => [] }),
  },
  {
    id: "start-open-failed",
    group: "project",
    title: "Start: a recent project cannot be opened",
    render: showAfterSteps(
      [{ click: "main [data-project-row]" }],
      showApp("/", {
        getCurrentProject: async () => null,
        openRecent: () => Promise.reject(createFailure("main/state.cannotOpen", "outside")),
      }),
    ),
  },
  {
    id: "overview",
    design: "uebersicht",
    group: "project",
    title: "Overview of a project with three sessions",
    render: showApp("/overview"),
  },
  {
    id: "overview-empty",
    group: "project",
    title: "Overview of a project without sessions",
    render: showApp("/overview", { getCurrentProject: async () => ({ ...PROJECT, sessions: [] }) }),
  },
  {
    id: "project-open-failed",
    group: "shell",
    title: "Another project cannot be opened",
    render: showAfterSteps(
      // “Projekt öffnen…”: the first entry after the recent projects
      [{ click: 'nav [role="menu"] hr + [role="menuitem"]' }],
      showApp("/overview", { openProject: () => Promise.reject(createFailure("main/state.cannotOpen", "outside")) }),
    ),
  },
  {
    id: "history-steps",
    group: "shell",
    title: "Undo and redo name their step",
    render: showApp(`/session/${SESSION_ID}/timeline`, {
      getHistoryState: async () => ({ undo: "Anker gesetzt: V-01", redo: "Notiz gelöscht", serial: 4 }),
    }),
  },
  {
    id: "history-undone",
    group: "shell",
    title: "Message after undo, with “Wiederholen” and “Zeigen”",
    render: showAfterSteps(
      [{ click: 'button[aria-description="Notiz gelöscht"]' }],
      showApp(`/session/${SESSION_ID}/timeline`, {
        getHistoryState: async () => ({ undo: "Notiz gelöscht", redo: null, serial: 4 }),
        undo: async () => ({
          label: "Notiz gelöscht",
          project: PROJECT,
          sessionView: SESSION_VIEW,
          historyTarget: { kind: "note", sourceId: "a1", atMediaMs: 61_000 },
        }),
      }),
    ),
  },
  {
    id: "search-hits",
    design: "suche",
    group: "shell",
    title: "Search: hits in all sessions",
    render: showSearch(`/session/${SESSION_ID}/transcription`, "feuerwehr", true),
  },
  {
    id: "search-nothing",
    design: "suche-leer",
    group: "shell",
    title: "Search: nothing found in this session",
    render: showSearch(`/session/${SESSION_ID}/transcription`, "Fütterung"),
  },
  {
    id: "search-empty",
    group: "shell",
    title: "Search: just opened, from the overview",
    render: showSearch("/overview", ""),
  },
  {
    id: "help-menu",
    design: "hilfe-menue",
    group: "shell",
    title: "Help menu: handbook, all keys, checking an export, legend, citation",
    render: showAfterSteps([{ click: HELP_BUTTON_SELECTOR }], showApp(`/session/${SESSION_ID}/timeline`)),
  },
  {
    id: "help-keys",
    design: "tasten",
    group: "shell",
    title: "All keys (F1)",
    render: showHelp(`/session/${SESSION_ID}/timeline`, '[aria-keyshortcuts="F1"]'),
  },
  {
    id: "cite",
    design: "zitieren",
    group: "shell",
    title: "Cite Feldspur: with the DOI for all versions",
    render: showHelp("/overview", "> button:last-child"),
  },
  {
    id: "cite-file",
    group: "shell",
    title: "Cite Feldspur: the file CITATION.cff",
    render: showHelp("/overview", "> button:last-child", [{ click: "dialog[open] button[aria-expanded]" }]),
  },
  {
    id: "cite-found",
    group: "shell",
    title: "Cite Feldspur: DOI of this version looked up",
    render: showHelp("/overview", "> button:last-child", [], {
      getCitationInfo: async () => ({
        ...CITATION,
        versionDoi: {
          doi: "10.5281/zenodo.24290000",
          url: "https://zenodo.org/records/24290000",
          checkedAt: "2026-12-08T09:00:00Z",
        },
      }),
    }),
  },
  {
    id: "cite-offline",
    group: "shell",
    title: "Cite Feldspur: Zenodo cannot be reached",
    render: showHelp("/overview", "> button:last-child", [{ click: 'dialog[open] [data-action="lookup"]' }], {
      lookupCitationDoi: async () => ({ state: "offline" }),
    }),
  },
  ...UNSAVED_CHANGES_STATES,
  ...SESSION_STATES,
  ...DATE_AWAITING_STATES,
  ...RESEARCHER_STATES,
  ...PROJECT_ORIGINALS_STATES,
  ...PROJECT_NARROW_WINDOW_STATES,
  ...PROJECT_EXPORT_GALLERY_STATES,
  {
    id: "session-unknown",
    group: "shell",
    title: "Address with a session that does not exist",
    render: showApp("/session/gone/material"),
  },
  {
    id: "start-loading",
    group: "shell",
    title: "Project still loading",
    showsLoadingPlaceholder: true,
    render: showApp("/", { getCurrentProject: () => new Promise(() => {}) }),
  },
  {
    id: "start-error",
    group: "shell",
    title: "Project cannot be read",
    render: showApp("/", {
      getCurrentProject: () => Promise.reject(createFailure("main/state.cannotOpen", "outside")),
    }),
  },
  {
    id: "room-unknown",
    group: "shell",
    title: "Address without room",
    render: showApp(`/session/${SESSION_ID}/basement`),
  },
  ...Object.entries(ROOM_TITLES).map(([room, title]) => ({
    id: `room-${room}`,
    group: `rooms/${room}`,
    title: `Room “${title}” in the frame`,
    design: ROOM_DESIGNS[room as keyof typeof ROOM_TITLES],
    render: showApp(`/session/${SESSION_ID}/${room}`),
  })),
  ...MATERIAL_STATES,
  ...TIMELINE_STATES,
  ...EXPORT_GALLERY_STATES,
  ...TRANSCRIPTION_ROOM_STATES,
  ...TRANSCRIPTION_LIST_STATES,
  ...TRANSCRIPTION_RECORDING_STATES,
  ...TRANSCRIPTION_TRANSCRIPT_STATES,
  ...TRANSCRIPTION_IMPORT_STATES,
  ...TRANSCRIPTION_NOTES_STATES,
  ...TRANSCRIPTION_DIARY_STATES,
  ...TRANSCRIPTION_CONTEXT_STATES,
  ...TRANSCRIPTION_PHOTO_STATES,
  ...PREVIEW_ROOM_STATES,
  ...MONTAGE_OVERLAY_STATES,
];

/** The search, opened with its button in the header and asked for `query`. */
function showSearch(at: string, query: string, all = false): () => ReactNode {
  return showAfterSteps(
    [
      { click: 'header button[aria-keyshortcuts="Control+K"], header button[aria-keyshortcuts="Meta+K"]' },
      ...(all ? [{ click: "dialog[data-bare] label:last-of-type input" }] : []),
      { type: query, into: 'dialog[data-bare] [role="combobox"]' },
    ],
    showApp(at),
  );
}

/** A dialog of the help menu, opened through the menu: `entry` selects the menu entry. */
function showHelp(at: string, entry: string, more: readonly GalleryStep[] = [], calls: Partial<Platform> = {}) {
  return showAfterSteps(
    [{ click: HELP_BUTTON_SELECTOR }, { click: `header [role="menu"] ${entry}` }, ...more],
    showApp(at, calls),
  );
}
