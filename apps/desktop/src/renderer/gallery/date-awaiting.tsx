/**
 * States of the gallery for a session whose date still waits for its material (`ProjectSession.isDateAwaitingMaterial`):
 * the day it was created on may stand nowhere.
 */
import type { SessionView } from "../../shared/api.ts";
import type { Platform } from "../platform/index.ts";
import { showAfterSteps, showApp } from "./acting.tsx";
import { PROJECT, SESSION_ID, SESSION_VIEW } from "./fixtures.ts";
import { OVERVIEW } from "./overview-fixture.ts";
import { getFileDetailsSelector } from "./material-selectors.ts";
import type { GalleryState } from "./states.tsx";

const ROOM = `/session/${SESSION_ID}/material`;
/** “Einsatzdaten…” in the header, beside the session's title and place. */
const DETAILS_SELECTOR = "header h1 ~ button";

/** The details of such a session with the bar and the header around it, and the overview. */
export const DATE_AWAITING_STATES: readonly GalleryState[] = [
  {
    id: "session-details-date-awaiting",
    group: "project",
    title:
      "Session details while the date waits for the material: the field is empty; bar and header name no day either",
    render: showAfterSteps([{ click: DETAILS_SELECTOR }], showApp(ROOM, getAwaitingDateCalls())),
  },
  {
    id: "material-time-entry-date-awaiting",
    group: "rooms/material",
    title: "Entering a time of day while nobody knows the session's day: the date beside the field is still open",
    render: showAfterSteps(
      [
        { click: "main #file-f14 td span > button:first-of-type" },
        { type: "1105", into: "dialog[open] form input[type=text]" },
      ],
      showApp(
        ROOM,
        getAwaitingDateCalls({
          sources: SESSION_VIEW.sources,
          allDevices: SESSION_VIEW.allDevices,
          devices: SESSION_VIEW.devices,
        }),
      ),
    ),
  },
  {
    id: "material-file-details-date-awaiting",
    group: "rooms/material",
    title: "The details of a file while nobody knows the session's day: its time stands there, the date is open",
    render: showAfterSteps(
      [{ click: getFileDetailsSelector("v2") }],
      showApp(
        ROOM,
        getAwaitingDateCalls({
          sources: SESSION_VIEW.sources,
          allDevices: SESSION_VIEW.allDevices,
          devices: SESSION_VIEW.devices,
        }),
      ),
    ),
  },
  {
    id: "overview-date-awaiting",
    group: "project",
    title: "Overview with a session whose date waits for the material",
    render: showApp("/overview", getAwaitingDateCalls()),
  },
];

/**
 * A project whose first session was created without a date and holds no file that says what day it was.
 *
 * @param files What the open session holds; nothing by default.
 */
function getAwaitingDateCalls(files: Partial<SessionView> = {}): Partial<Platform> {
  const [firstSession, ...otherSessions] = PROJECT.sessions;
  const awaitingSession = { ...firstSession!, isDateFollowingMaterial: true, isDateAwaitingMaterial: true };
  const [firstOverviewSession, ...otherOverviewSessions] = OVERVIEW.sessions;
  return {
    getCurrentProject: async () => ({ ...PROJECT, sessions: [...otherSessions, awaitingSession] }),
    getProjectOverview: async () => ({
      ...OVERVIEW,
      sessions: [
        ...otherOverviewSessions,
        { ...firstOverviewSession!, isDateAwaitingMaterial: true, material: [], marks: [], sources: 0 },
      ],
    }),
    getSession: async () => ({
      ...SESSION_VIEW,
      session: awaitingSession,
      sources: [],
      allDevices: [],
      devices: [],
      ...files,
    }),
  };
}
