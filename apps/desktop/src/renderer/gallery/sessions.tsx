/**
 * States of the gallery for sessions as a whole: the overview with and without sessions, the dialog that creates
 * one, its details, renaming in the header, the session's menu in the bar and the question before deleting.
 */
import { after, app } from "./acting.tsx";
import { PROJECT, SESSION_ID } from "./fixtures.ts";
import type { GalleryState } from "./states.tsx";

const ROOM = `/session/${SESSION_ID}/material`;
/** The menu of the first session in the bar, and one of its entries by position. */
const SESSION_MENU = 'nav li button[aria-haspopup="menu"]';
const menuEntry = (position: number) => `nav li [role="menu"] [role="menuitem"]:nth-of-type(${position})`;

/** The states, in the order in which the work meets them. */
export const SESSION_STATES: readonly GalleryState[] = [
  {
    id: "overview-first-session",
    group: "project",
    title: "Overview of a project without sessions: the first one, with a preview of the header",
    render: after(
      [{ type: "Wochenmarkt Südstadt", into: "main form input" }],
      app("/overview", { currentProject: async () => ({ ...PROJECT, sessions: [] }) }),
    ),
  },
  {
    id: "overview-by-place",
    group: "project",
    title: "Overview: grouped by place, one session without a tick, tables copied",
    render: after(
      [
        { click: 'main [role="switch"]' },
        { click: "main li:nth-of-type(3) input" },
        { click: "main section:last-of-type header button:last-of-type" },
      ],
      app("/overview", { copyTable: async () => {} }),
    ),
  },
  {
    id: "overview-counting",
    group: "project",
    title: "Overview while the sessions are counted",
    render: app("/overview", { projectOverview: () => new Promise(() => {}) }),
  },
  {
    id: "session-new",
    group: "project",
    title: "New session: a name is missing",
    render: after([{ click: "nav > div > button" }, { click: 'dialog[open] button[type="submit"]' }], app("/overview")),
  },
  {
    id: "session-menu",
    group: "project",
    title: "Menu of a session in the bar",
    render: after([{ click: SESSION_MENU }], app(ROOM)),
  },
  {
    id: "session-details",
    group: "project",
    title: "Session details (“Einsatzdaten”)",
    render: after([{ click: SESSION_MENU }, { click: menuEntry(1) }], app(ROOM)),
  },
  {
    id: "session-details-invalid",
    group: "project",
    title: "Session details: fields that cannot be saved say why",
    render: after(
      [
        { click: SESSION_MENU },
        { click: menuEntry(1) },
        { type: "", into: "dialog[open] input" },
        { type: "lange", into: 'dialog[open] input[inputmode="decimal"]' },
        { click: 'dialog[open] [role="group"] button:not([aria-label])' },
        { leave: "dialog[open] input" },
      ],
      app(ROOM),
    ),
  },
  {
    id: "session-rename",
    group: "project",
    title: "Renaming a session in the header (F2)",
    render: after([{ click: SESSION_MENU }, { click: menuEntry(2) }], app(ROOM)),
  },
  {
    id: "session-delete",
    group: "project",
    title: "Question before a session is deleted",
    render: after([{ click: SESSION_MENU }, { click: menuEntry(3) }], app(ROOM)),
  },
];
