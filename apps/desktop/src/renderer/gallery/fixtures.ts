/**
 * Fixed, made-up sample data for the state gallery (`states.tsx`). Small and immutable so that images of the states
 * stay comparable. If a room is added that needs more (sources, transcript), the collection grows here, not in the
 * states.
 */
import type { ProjectInfo } from "../../shared/api.ts";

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
export const SESSION_ID = "einsatz-1";

/** A project with three sessions, including a long title that shows wrapping and truncation. */
export const PROJECT: ProjectInfo = {
  path: "/Beispiel/Zoo.feldspur",
  name: "Zoobesuche",
  sessions: [
    session(SESSION_ID, "Zoo, erster Tag", "2026-09-14"),
    session("einsatz-2", "Zoo, zweiter Tag", "2026-09-15"),
    session("einsatz-3", "Nachgespräch mit der Tierpflege im Elefantenhaus und anschließender Rundgang", "2026-09-21"),
  ],
};
