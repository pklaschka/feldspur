/**
 * Fixed, made-up sample data for the state gallery (`states.tsx`). Small and immutable so that images of the states
 * stay comparable. If a room is added that needs more (sources, transcript), the collection grows here, not in the
 * states.
 */
import type { FieldSession } from "@feldspur/core";
import type { CitationInfo, ProjectInfo, RecentProject, SessionView } from "../../shared/api.ts";
import { ANCHORS, DEVICES, PROPOSALS } from "./material/material-devices-fixture.ts";
import { getSessionPlainDateTimeMs, SOURCES } from "./material/material-fixture.ts";
import { toMilliseconds } from "@feldspur/core/time";

/** The time of day at which the first recent project was opened today, as the design shows it. */
const OPENED_TODAY_PLAIN_TIME = Temporal.PlainTime.from("14:02");

/** Id of the session on which the rooms' states are shown. */
export const SESSION_ID = "session-1";

/** A project with three sessions, including a long title that shows wrapping and truncation. */
export const PROJECT: ProjectInfo = {
  path: "/Beispiel/Zoo.feldspur",
  name: "Zoobesuche",
  sessions: [
    createFieldSession(SESSION_ID, "Zoo, erster Tag", "2026-09-14"),
    createFieldSession("session-2", "Zoo, zweiter Tag", "2026-09-15"),
    createFieldSession(
      "session-3",
      "Nachgespräch mit der Tierpflege im Elefantenhaus und anschließender Rundgang",
      "2026-09-21",
    ),
  ],
};

/**
 * Recently opened projects: the open one first, opened today (“heute, 14:02”, whatever day the gallery runs on), two
 * others opened on an earlier day and one whose file is gone.
 */
export const RECENT: readonly RecentProject[] = [
  {
    ...createRecentProject("Zoo"),
    openedAt: Temporal.Now.zonedDateTimeISO().withPlainTime(OPENED_TODAY_PLAIN_TIME).toInstant().toString(),
    lastPlace: {
      kind: "session",
      sessionId: SESSION_ID,
      room: "transcription",
      sessionTitle: "Zoo, erster Tag",
      sessionPlainDateString: "2026-09-14",
      sourceId: "v1",
      sourceLabel: "V-01",
    },
  },
  { ...createRecentProject("Otter-Test"), lastPlace: { kind: "project", projectPart: "log" } },
  { ...createRecentProject("Lehrforschung Sommersemester"), lastPlace: { kind: "overview" } },
  createRecentProject("Verschwunden", true),
];

/** The running app as the bar's footer names it. */
export const CITATION: CitationInfo = { version: "0.6.0", releasePlainDateString: "2026-12-01", versionDoi: null };

/** The sample session's sound and video recordings: all of them analysed. */
const RECORDING_COUNT = SOURCES.filter(
  (source) => source.sourceKind === "audio" || source.sourceKind === "video",
).length;

/**
 * What a session holds, complete as the main process answers it (`getSessionView`): devices and files from
 * `material-fixture.ts`, a transcript, one diary entry, no context, notes or episodes yet.
 */
export const SESSION_VIEW: SessionView = {
  session: { ...PROJECT.sessions[0]!, extra: { DOI: "10.1234/zoo" } },
  diaryLookbackMinutes: 15,
  analyzedCount: RECORDING_COUNT,
  recordingWithSoundCount: RECORDING_COUNT,
  sources: SOURCES,
  allDevices: DEVICES,
  devices: DEVICES.filter((device) => device.sourceKind !== "diary"),
  anchors: ANCHORS,
  placementsBeforeChange: [],
  proposals: PROPOSALS,
  conflictGroups: [],
  context: [],
  transcriptLines: [
    {
      id: "line-v2-1",
      sourceId: "v2",
      atMediaMs: 410_000,
      plainDateTimeMs: getSessionPlainDateTimeMs(10, 40, 2),
      speaker: "B2",
      text: "Drei Meter. Wegen der Feuerwehrzufahrt, ja.",
      isUnreadImport: false,
    },
    {
      id: "line-a1-1",
      sourceId: "a1",
      atMediaMs: 2_291_000,
      plainDateTimeMs: getSessionPlainDateTimeMs(10, 40, 11),
      speaker: "",
      text: "Im Rekorder schon mitgeschrieben: Drei Meter. Wegen der Feuerwehrzufahrt, ja.",
      isUnreadImport: false,
    },
  ],
  sourceNotes: [],
  diaryEntries: [
    {
      id: "e2",
      diaryEntryNumberInSession: 2,
      shortText: "… „Seit die Zufahrt frei bleiben muss, ist alles enger.“ (Feuerwehr)",
      fullText: "",
      notedAtPlainTimeString: "10:56",
      lookbackRange: {
        startPlainDateTimeMs: getSessionPlainDateTimeMs(10, 41),
        endPlainDateTimeMs: getSessionPlainDateTimeMs(10, 56),
      },
      lookbackMinutes: null,
      diaryEntryMode: "short",
      frames: [{ sourceId: "t2", diaryPageNumber: 2, diaryPageLabel: "2", x: 0.1, y: 0.2, width: 0.8, height: 0.3 }],
      role: "timeline",
      title: "",
      contextMade: "",
      refs: [],
      contextPosition: null,
      diaryEntryKind: "timed",
      marginNoteOfDiaryEntryId: null,
      marginNoteIds: [],
      isEndConfirmed: false,
      isTranscribed: false,
      label: "T-02 · 2",
      continuation: null,
    },
  ],
  scanPages: [],
  episodes: null,
  gaps: [],
  episodeEditCount: 0,
  projectDataset: {},
};

/** The same session where photo F-003 lies in the stack of F-002: both show the same. */
export const VIEW_WITH_PHOTO_STACK: SessionView = {
  ...SESSION_VIEW,
  sources: SESSION_VIEW.sources.map((source) => {
    if (source.id === "f2") return { ...source, furtherImageIds: ["f3"] };
    if (source.id === "f3") return { ...source, mainImageId: "f2", placementBasisKind: "mainImage" };
    return source;
  }),
};

/** Values per second of a made-up envelope, as the main process gives them. */
const ENVELOPE_RATE = 4;

/**
 * Made-up envelopes for the session's recordings: a murmur that swells and ebbs, with a loud spot now and then.
 * The same for every run, so pictures of the gallery do not differ.
 */
export const ENVELOPES = Object.fromEntries(
  SOURCES.filter((source) => (source.sourceKind === "audio" || source.sourceKind === "video") && source.durationMs).map(
    (source, rowIndex) => {
      const loudnessValues = Uint8Array.from(
        { length: Math.round((source.durationMs! / 1000) * ENVELOPE_RATE) },
        (_, sampleIndex) => {
          const murmur = 70 + 50 * Math.sin(sampleIndex / 37 + rowIndex) + 30 * Math.sin(sampleIndex / 5.3);
          const isLoudSpot = (sampleIndex + rowIndex * 131) % 410 < 6;
          return Math.max(8, Math.min(250, Math.round(isLoudSpot ? 230 : murmur)));
        },
      );
      return [source.id, { rate: ENVELOPE_RATE, loudnessValues }];
    },
  ),
);

/** A session of the sample project, at the zoo in Berlin, without extra fields or dataset details of its own. */
export function createFieldSession(id: string, title: string, date: string): FieldSession {
  return {
    id,
    title,
    date,
    place: "Zoo",
    timeZone: "Europe/Berlin",
    diaryLookbackMs: toMilliseconds({ minutes: 15 }),
    extra: {},
    episodes: false,
    isDateFollowingMaterial: false,
    isDateUnknown: false,
    dataset: {},
  };
}

function createRecentProject(name: string, missing = false): RecentProject {
  return {
    path: `/Beispiel/${name}.feldspur`,
    name,
    openedAt: "2026-09-21T16:40:00Z",
    folder: "~/Forschung",
    missing,
    lastPlace: null,
  };
}
