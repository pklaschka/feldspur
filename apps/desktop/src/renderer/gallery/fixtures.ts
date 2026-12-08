/**
 * Fixed, made-up sample data for the state gallery (`states.tsx`). Small and immutable so that images of the states
 * stay comparable. If a room is added that needs more (sources, transcript), the collection grows here, not in the
 * states.
 */
import type { CitationInfo, ProjectInfo, RecentProject, SessionView } from "../../shared/api.ts";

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

const clock = (hours: number, minutes: number, seconds = 0) => ((hours * 60 + minutes) * 60 + seconds) * 1000;

/**
 * What a session holds, as far as the frame needs it so far (the search). Only the fields in use are filled; the
 * rooms extend this as they are built.
 */
export const VIEW = {
  session: { ...PROJECT.sessions[0]!, extra: { DOI: "10.1234/zoo" } },
  diaryLookbackMin: 15,
  rows: [
    {
      id: "a1",
      label: "A-01",
      deviceLabel: "Rekorder",
      fileName: "ZOOM0001.WAV",
      personName: "TB",
      startMs: clock(10, 2),
    },
    {
      id: "v2",
      label: "V-02",
      deviceLabel: "Kamera Stativ",
      fileName: "C0002.MP4",
      personName: "TB",
      startMs: clock(10, 33),
    },
    { id: "t2", label: "T-02", deviceLabel: "Tagebuch", fileName: "Heft.pdf", personName: "TA", startMs: null },
  ],
  transcript: [
    {
      sourceId: "v2",
      atMs: 410_000,
      clockMs: clock(10, 40, 2),
      speaker: "B2",
      text: "Drei Meter. Wegen der Feuerwehrzufahrt, ja.",
    },
    {
      sourceId: "a1",
      atMs: 2_291_000,
      clockMs: clock(10, 40, 11),
      speaker: "",
      text: "Im Rekorder schon mitgeschrieben: Drei Meter. Wegen der Feuerwehrzufahrt, ja.",
    },
  ],
  notes: [],
  diary: [
    {
      id: "e2",
      number: 2,
      shortText: "… „Seit die Zufahrt frei bleiben muss, ist alles enger.“ (Feuerwehr)",
      fullText: "",
      notedAt: "10:56",
      window: { fromMs: clock(10, 41), toMs: clock(10, 56) },
      regions: [{ sourceId: "t2", pageLabel: "S. 2" }],
    },
  ],
  episodes: [],
} as unknown as SessionView;
