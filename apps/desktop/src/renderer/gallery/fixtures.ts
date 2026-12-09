/**
 * Fixed, made-up sample data for the state gallery (`states.tsx`). Small and immutable so that images of the states
 * stay comparable. If a room is added that needs more (sources, transcript), the collection grows here, not in the
 * states.
 */
import type { CitationInfo, ProjectInfo, RecentProject } from "../../shared/api.ts";

type Session = ProjectInfo["sessions"][number];

const session = (id: string, title: string, date: string): Session => ({
  id,
  title,
  date,
  place: "Zoo",
  timeZone: "Europe/Berlin",
  diaryLookbackMs: 15 * 60_000,
  extra: {},
  episodes: false,
  dataset: {},
});

/** Id of the session on which the rooms' states are shown. */
export const SESSION_ID = "session-1";

/** A project with three sessions, including a long title that shows wrapping and truncation. */
export const PROJECT: ProjectInfo = {
  path: "/Beispiel/Zoo.feldspur",
  name: "Zoobesuche",
  sessions: [
    session(SESSION_ID, "Zoo, erster Tag", "2026-09-14"),
    session("session-2", "Zoo, zweiter Tag", "2026-09-15"),
    session("session-3", "Nachgespräch mit der Tierpflege im Elefantenhaus und anschließender Rundgang", "2026-09-21"),
  ],
};

const recent = (name: string, missing = false): RecentProject => ({
  path: `/Beispiel/${name}.feldspur`,
  name,
  openedAt: "2026-09-21T16:40:00Z",
  folder: "~/Forschung",
  missing,
});

/** Recently opened projects: the open one first, two others and one whose file is gone. */
export const RECENT: readonly RecentProject[] = [
  recent("Zoo"),
  recent("Otter-Test"),
  recent("Lehrforschung Sommersemester"),
  recent("Verschwunden", true),
];

/** The running app as the bar's foot names it. */
export const CITATION: CitationInfo = { version: "0.6.0", released: "2026-12-01", versionDoi: null };
