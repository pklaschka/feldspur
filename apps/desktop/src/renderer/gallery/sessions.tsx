/**
 * States of the gallery for sessions as a whole: the overview with and without sessions, a session just created and
 * named in its header, its details, renaming in the header, the session's menu in the bar and the question before
 * deleting.
 */
import type { Platform } from "../platform/index.ts";
import { showAfterSteps, showApp } from "./acting.tsx";
import { createProjectSession, PROJECT, SESSION_ID, SESSION_VIEW } from "./fixtures.ts";
import { OVERVIEW } from "./overview-fixture.ts";
import { BACKUPS, CHANGE_LOG } from "./project-fixture.ts";
import { RESEARCHERS } from "./researchers.tsx";
import type { GalleryState } from "./states.tsx";

const ROOM = `/session/${SESSION_ID}/material`;
/** The menu of the first session in the bar, and one of its entries by position. */
const SESSION_MENU = 'nav li button[aria-haspopup="menu"]';

/** The session with a licence and keywords of its own. */
const OWN_DATASET = {
  ...SESSION_VIEW,
  session: { ...SESSION_VIEW.session, dataset: { license: "Alle Rechte vorbehalten", keywords: "Zoo, Elefantenhaus" } },
};

/** Contributors with and without a role, one with a long name and an ORCID iD. */
const CONTRIBUTORS_TEXT =
  "Testperson B, 0000-0002-1694-233X\tSeminarleitung\nTestperson Charlotte Beispiel-Musterfrau\tDozentin\nTestperson D";

/** The session with contributors of its own. */
const OWN_CONTRIBUTORS = {
  ...SESSION_VIEW,
  session: { ...SESSION_VIEW.session, dataset: { contributors: CONTRIBUTORS_TEXT } },
};

/** “Projekt und Datensatz” with its form, from the first visit to a form that has just saved. */
const DATASET_STATES: readonly GalleryState[] = [
  {
    id: "project-settings",
    design: "projekt",
    group: "project",
    title: "“Projekt und Datensatz”: dataset details",
    render: showApp("/project/dataset", { getResearchers: async () => RESEARCHERS }),
  },
  {
    id: "project-settings-empty",
    group: "project",
    title: "“Projekt und Datensatz”: nothing entered yet",
    render: showApp("/project/dataset", { getProjectOverview: async () => ({ ...OVERVIEW, dataset: {} }) }),
  },
  {
    id: "project-settings-researchers",
    design: "projekt",
    group: "project",
    title: "“Projekt und Datensatz”: creators chosen from “Forschende”, the menu open",
    render: showAfterSteps(
      [{ click: 'main [data-add] button[aria-haspopup="menu"]' }],
      showApp("/project/dataset", { getResearchers: async () => RESEARCHERS }),
    ),
  },
  {
    id: "project-settings-saved",
    design: "projekt",
    group: "project",
    title: "“Projekt und Datensatz”: a choice just saved, an ORCID iD that does not fit",
    render: showAfterSteps(
      [
        { type: "0000-0002-1825-009", into: 'main input[placeholder^="0000"]' },
        { leave: 'main input[placeholder^="0000"]' },
        { click: 'main [role="group"] button[aria-pressed="false"]' },
      ],
      () => showApp("/project/dataset", getKeepingDatasetCalls())(),
    ),
  },
];

/** The area below the rows of the contributors in a session's details: the one list with a third person. */
const CONTRIBUTORS_ADD_AREA = 'dialog[open] fieldset:has([data-person="2"]) [data-add]';

/** Contributors (= „Mitwirkende“) with their roles, for the project and in the narrower dialog of a session. */
const CONTRIBUTOR_STATES: readonly GalleryState[] = [
  {
    id: "project-settings-contributors",
    group: "project",
    title: "“Projekt und Datensatz”: contributors with and without a role",
    render: showApp("/project/dataset", {
      getProjectOverview: async () => ({
        ...OVERVIEW,
        dataset: { ...OVERVIEW.dataset, contributors: CONTRIBUTORS_TEXT },
      }),
    }),
  },
  {
    id: "session-details-contributors",
    group: "project",
    title: "“Einsatzdaten”: contributors of the session's own, with and without a role, and a new row",
    render: showAfterSteps(
      [
        { click: SESSION_MENU },
        { click: getMenuEntrySelector(1) },
        // “Andere Person eintragen”: focus goes to the new row, which scrolls the contributors into view
        { click: `${CONTRIBUTORS_ADD_AREA} button[aria-haspopup="menu"]` },
        { click: `${CONTRIBUTORS_ADD_AREA} [role="menuitem"]:last-of-type` },
      ],
      showApp(ROOM, { getSession: async () => OWN_CONTRIBUTORS }),
    ),
  },
];

/** The parts “Sicherungen” and “Änderungsprotokoll” of “Projekt und Datensatz”. */
const PROJECT_PARTS: readonly GalleryState[] = [
  {
    id: "project-backups",
    design: "projekt-sicherungen",
    group: "project",
    title: "“Projekt und Datensatz”: backups",
    render: showApp("/project/backups", { getBackups: async () => BACKUPS }),
  },
  {
    id: "project-backups-copy",
    design: "projekt-sicherung-kopie",
    group: "project",
    title: "“Projekt und Datensatz”: the sheet that opens a backup as a copy, below its row",
    render: showAfterSteps(
      [{ click: "main tbody tr:nth-of-type(3) td > button" }],
      showApp("/project/backups", { getBackups: async () => BACKUPS }),
    ),
  },
  {
    id: "project-backups-failed",
    group: "project",
    title: "“Projekt und Datensatz”: no backups yet, and the last automatic one failed",
    render: showApp("/project/backups", {
      getBackups: async () => ({
        ...BACKUPS,
        backups: [],
        lastAutomaticAt: null,
        lastError: {
          code: "main/backup.autoBackupFailed",
          origin: "main/backup",
          kind: "outside",
          params: {},
          message: "main/backup.autoBackupFailed {}",
          cause: { name: "Error", message: "ENOSPC: no space left on device", code: "ENOSPC" },
        },
      }),
    }),
  },
  {
    id: "project-log",
    design: "projekt-protokoll",
    group: "project",
    title: "“Projekt und Datensatz”: change log, one step opened",
    render: showAfterSteps(
      [{ click: "main tbody tr:nth-of-type(2) summary" }],
      showApp("/project/log", { changeLog: async () => CHANGE_LOG }),
    ),
  },
  {
    id: "project-log-filtered",
    design: "projekt-protokoll",
    group: "project",
    title: "“Projekt und Datensatz”: change log narrowed to one session and a search that nothing matches",
    render: showApp(`/project/log?session=${SESSION_ID}&query=Gehege`, { changeLog: async () => [] }),
  },
  {
    id: "project-log-empty",
    group: "project",
    title: "“Projekt und Datensatz”: change log of a new project",
    render: showApp("/project/log", { changeLog: async () => [] }),
  },
];

/** The states, in the order in which the work meets them. */
export const SESSION_STATES: readonly GalleryState[] = [
  ...DATASET_STATES,
  ...CONTRIBUTOR_STATES,
  ...PROJECT_PARTS,
  {
    id: "overview-first-session",
    group: "project",
    title: "Overview of a project without sessions: the first one, with a preview of the header",
    render: showAfterSteps(
      [{ type: "Wochenmarkt Südstadt", into: "main form input" }],
      showApp("/overview", { getCurrentProject: async () => ({ ...PROJECT, sessions: [] }) }),
    ),
  },
  {
    id: "overview-by-place",
    group: "project",
    title: "Overview: grouped by place, one session without a tick, tables copied",
    render: showAfterSteps(
      [
        { click: 'main [role="switch"]' },
        { click: "main li:nth-of-type(3) input" },
        { click: "main section:last-of-type header button:last-of-type" },
      ],
      showApp("/overview", { copyTable: async () => {} }),
    ),
  },
  {
    id: "overview-counting",
    group: "project",
    title: "Overview while the sessions are counted",
    render: showApp("/overview", { getProjectOverview: () => new Promise(() => {}) }),
  },
  {
    id: "session-new",
    design: "neu",
    group: "project",
    title: "New session, just created: name, date and place as fields in its header, the date still from the material",
    render: showAfterSteps([{ click: "nav > div > button" }], showApp("/overview", getNewSessionCalls())),
  },
  {
    id: "session-menu",
    design: "einsatz-menue",
    group: "project",
    title: "Menu of a session in the bar",
    render: showAfterSteps([{ click: SESSION_MENU }], showApp(ROOM)),
  },
  {
    id: "session-details",
    design: "einsatzdaten",
    group: "project",
    title: "Session details (“Einsatzdaten”), with the researchers who were present",
    render: showAfterSteps(
      [{ click: SESSION_MENU }, { click: getMenuEntrySelector(1) }],
      showApp(ROOM, { getResearchers: async () => RESEARCHERS }),
    ),
  },
  {
    id: "session-details-invalid",
    group: "project",
    title: "Session details: fields that cannot be saved say why",
    render: showAfterSteps(
      [
        { click: SESSION_MENU },
        { click: getMenuEntrySelector(1) },
        { type: "", into: "dialog[open] input" },
        { type: "lange", into: 'dialog[open] input[inputmode="decimal"]' },
        { click: "dialog[open] fieldset:has(input) button:not([aria-label])" },
        { leave: "dialog[open] input" },
      ],
      showApp(ROOM),
    ),
  },
  {
    id: "session-details-dataset",
    group: "project",
    title: "Session details: dataset details that hold for this session only",
    render: showAfterSteps(
      [{ click: SESSION_MENU }, { click: getMenuEntrySelector(1) }],
      showApp(ROOM, { getSession: async () => OWN_DATASET }),
    ),
  },
  {
    id: "session-rename",
    group: "project",
    title: "Renaming a session in the header (F2)",
    render: showAfterSteps([{ click: SESSION_MENU }, { click: getMenuEntrySelector(2) }], showApp(ROOM)),
  },
  {
    id: "session-delete",
    group: "project",
    title: "Question before a session is deleted",
    render: showAfterSteps([{ click: SESSION_MENU }, { click: getMenuEntrySelector(3) }], showApp(ROOM)),
  },
  {
    id: "session-deleted",
    design: "einsatz-geloescht",
    group: "project",
    title: "Message after a session without material was deleted, with “Rückgängig”",
    render: showAfterSteps(
      [
        { click: 'nav li:nth-of-type(2) button[aria-haspopup="menu"]' },
        { click: 'nav li:nth-of-type(2) [role="menu"] [role="menuitem"]:nth-of-type(3)' },
        // “Einsatz löschen”: the last of the dialog's buttons
        { click: "dialog[open] > div:last-child > button:last-child" },
      ],
      showApp(`/session/${SESSION_ID}/timeline`, getDeletingSessionCalls()),
    ),
  },
];

function getMenuEntrySelector(position: number) {
  return `nav li [role="menu"] [role="menuitem"]:nth-of-type(${position})`;
}

/** A stand-in that keeps the dataset details it is given, as the project does. */
function getKeepingDatasetCalls(): Partial<Platform> {
  let stored = OVERVIEW.dataset;
  return {
    getProjectOverview: async () => ({ ...OVERVIEW, dataset: stored }),
    setProjectDataset: async (dataset) => (stored = dataset),
  };
}

/**
 * A stand-in that creates the session “Neuer Einsatz” without files, as the command does: its date follows the
 * material, so the header's date field is empty; the day it carries meanwhile is fixed instead of today.
 */
function getNewSessionCalls(): Partial<Platform> {
  const newSession = {
    ...createProjectSession("session-new", "Neuer Einsatz", "2026-09-28"),
    place: "",
    isDateFollowingMaterial: true,
    isDateAwaitingMaterial: true,
  };
  return {
    createSession: async () => ({ ...PROJECT, sessions: [...PROJECT.sessions, newSession] }),
    getSession: async () => ({
      ...SESSION_VIEW,
      session: { ...SESSION_VIEW.session, ...newSession },
      sources: [],
      allDevices: [],
      devices: [],
    }),
  };
}

/** A stand-in that deletes the second session, which had no files yet, as one step of the history. */
function getDeletingSessionCalls(): Partial<Platform> {
  let historyState = { undo: null as string | null, redo: null, serial: 0 };
  const [openSession, deletedSession, ...rest] = PROJECT.sessions;
  return {
    getHistoryState: async () => historyState,
    deleteSession: async () => {
      historyState = { undo: "Einsatz gelöscht", redo: null, serial: 1 };
      return {
        project: { ...PROJECT, sessions: [openSession!, ...rest] },
        deletedSessionTitle: deletedSession!.title,
        deletedSessionSourceCount: 0,
      };
    },
  };
}
