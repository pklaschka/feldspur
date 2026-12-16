/**
 * Fixed, made-up sample data for the state gallery (`states.tsx`). Small and immutable so that images of the states
 * stay comparable. If a room is added that needs more (sources, transcript), the collection grows here, not in the
 * states.
 */
import type { CitationInfo, ProjectInfo, ProjectSession, RecentProject, SessionView } from "../../shared/api.ts";
import { ANCHORS, getSessionPlainDateTimeMs, DEVICES, PROPOSALS, SOURCES } from "./material-fixture.ts";
import { toMilliseconds } from "@feldspur/core/time";

/** A session of the sample project, at the zoo in Berlin, without extra fields or dataset details of its own. */
export const createProjectSession = (id: string, title: string, date: string): ProjectSession => ({
  id,
  title,
  date,
  place: "Zoo",
  timeZone: "Europe/Berlin",
  diaryLookbackMs: toMilliseconds({ minutes: 15 }),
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
    createProjectSession(SESSION_ID, "Zoo, erster Tag", "2026-09-14"),
    createProjectSession("session-2", "Zoo, zweiter Tag", "2026-09-15"),
    createProjectSession(
      "session-3",
      "Nachgespräch mit der Tierpflege im Elefantenhaus und anschließender Rundgang",
      "2026-09-21",
    ),
  ],
};

const createRecentProject = (name: string, missing = false): RecentProject => ({
  path: `/Beispiel/${name}.feldspur`,
  name,
  openedAt: "2026-09-21T16:40:00Z",
  folder: "~/Forschung",
  missing,
  lastPlace: null,
});

/** Recently opened projects: the open one first, two others and one whose file is gone. */
export const RECENT: readonly RecentProject[] = [
  {
    ...createRecentProject("Zoo"),
    lastPlace: {
      kind: "session",
      sessionId: SESSION_ID,
      room: "transcription",
      sessionTitle: "Zoo, erster Tag",
      sessionPlainDateString: "2026-09-14",
    },
  },
  { ...createRecentProject("Otter-Test"), lastPlace: { kind: "project", part: "log" } },
  { ...createRecentProject("Lehrforschung Sommersemester"), lastPlace: { kind: "overview" } },
  createRecentProject("Verschwunden", true),
];

/** The running app as the bar's foot names it. */
export const CITATION: CitationInfo = { version: "0.6.0", released: "2026-12-01", versionDoi: null };

/**
 * What a session holds, as far as the frame and the rooms built so far need it. Devices and files are complete
 * (`material-fixture.ts`); of the rest only the fields in use are filled, and the rooms extend this as they are built.
 */
export const VIEW = {
  session: { ...PROJECT.sessions[0]!, extra: { DOI: "10.1234/zoo" } },
  diaryLookbackMin: 15,
  analyzedCount: SOURCES.filter((source) => source.kind === "audio" || source.kind === "video").length,
  sources: SOURCES,
  allDevices: DEVICES,
  devices: DEVICES.filter((device) => device.kind !== "diary"),
  anchors: ANCHORS,
  placementsBeforeChange: [],
  proposals: PROPOSALS,
  transcript: [
    {
      sourceId: "v2",
      atMediaMs: 410_000,
      plainDateTimeMs: getSessionPlainDateTimeMs(10, 40, 2),
      speaker: "B2",
      text: "Drei Meter. Wegen der Feuerwehrzufahrt, ja.",
    },
    {
      sourceId: "a1",
      atMediaMs: 2_291_000,
      plainDateTimeMs: getSessionPlainDateTimeMs(10, 40, 11),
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
      window: {
        fromPlainDateTimeMs: getSessionPlainDateTimeMs(10, 41),
        toPlainDateTimeMs: getSessionPlainDateTimeMs(10, 56),
      },
      regions: [{ sourceId: "t2", pageLabel: "S. 2" }],
    },
  ],
  episodes: null,
  gaps: [],
  episodeEdits: 0,
} as unknown as SessionView;

/** Values per second of a made-up envelope, as the main process gives them. */
const ENVELOPE_RATE = 4;

/**
 * Made-up envelopes for the session's recordings: a murmur that swells and ebbs, with a loud spot now and then.
 * The same for every run, so pictures of the gallery do not differ.
 */
export const ENVELOPES = Object.fromEntries(
  SOURCES.filter((source) => (source.kind === "audio" || source.kind === "video") && source.durationMs).map(
    (source, rowIndex) => {
      const loudnessValues = Uint8Array.from(
        { length: Math.round((source.durationMs! / 1000) * ENVELOPE_RATE) },
        (_, index) => {
          const murmur = 70 + 50 * Math.sin(index / 37 + rowIndex) + 30 * Math.sin(index / 5.3);
          const isLoudSpot = (index + rowIndex * 131) % 410 < 6;
          return Math.max(8, Math.min(250, Math.round(isLoudSpot ? 230 : murmur)));
        },
      );
      return [source.id, { rate: ENVELOPE_RATE, loudnessValues }];
    },
  ),
);
