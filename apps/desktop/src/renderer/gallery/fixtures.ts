/**
 * Feste, erfundene Beispieldaten für die Zustandsgalerie (`states.tsx`). Klein und unveränderlich, damit Bilder
 * der Zustände vergleichbar bleiben. Kommt ein Raum dazu, der mehr braucht (Quellen, Transkript), wächst die
 * Sammlung hier, nicht in den Zuständen.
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

/** Kennung des Einsatzes, an dem die Zustände der Räume gezeigt werden. */
export const SESSION_ID = "einsatz-1";

/** Ein Projekt mit drei Einsätzen, darunter ein langer Titel, an dem sich Umbruch und Kürzung zeigen. */
export const PROJECT: ProjectInfo = {
  path: "/Beispiel/Zoo.feldspur",
  name: "Zoobesuche",
  sessions: [
    session(SESSION_ID, "Zoo, erster Tag", "2026-09-14"),
    session("einsatz-2", "Zoo, zweiter Tag", "2026-09-15"),
    session("einsatz-3", "Nachgespräch mit der Tierpflege im Elefantenhaus und anschließender Rundgang", "2026-09-21"),
  ],
};
