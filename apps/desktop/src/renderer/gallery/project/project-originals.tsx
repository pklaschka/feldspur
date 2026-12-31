/**
 * States of the gallery for the part “Originaldateien” of “Projekt und Datensatz”: one changed and two missing
 * originals, everything in order after a full check, a check while it runs, what a search came to, and a project
 * without originals.
 */
import type { OriginalsSearchResult, ProjectInfo, ProjectOriginals } from "../../../shared/api/index.ts";
import { showAfterSteps, showApp } from "../acting.tsx";
import { PROJECT, SESSION_ID } from "../fixtures/index.ts";
import { CHANGE_LOG } from "./project-fixture.ts";
import type { GalleryState } from "../galleryState.ts";

const ORIGINALS_PATH = "/project/originals";
const SSD = "/Volumes/Feld-SSD/Zoo";

/** Three folders: the first day's with one changed and two missing files, the second's in order, the diary's. */
export const AT_RISK: ProjectOriginals = {
  total: 27,
  folders: [
    {
      path: `${SSD}/2026-09-14_Gehege`,
      sessionIds: [SESSION_ID],
      fileCount: 12,
      missingCount: 2,
      changedCount: 1,
      uncheckedCount: 0,
    },
    {
      path: `${SSD}/Forschungsprojekt Zoobesuche/Rohmaterial/Kamera auf dem Stativ/2026-09-15_Gehege`,
      sessionIds: ["session-2"],
      fileCount: 9,
      missingCount: 0,
      changedCount: 0,
      uncheckedCount: 0,
    },
    {
      path: "~/Forschung/Zoo/Tagebuch",
      sessionIds: [SESSION_ID, "session-2", "session-3"],
      fileCount: 6,
      missingCount: 0,
      changedCount: 0,
      uncheckedCount: 0,
    },
  ],
  atRisk: [
    {
      sourceId: "v2",
      sessionId: SESSION_ID,
      label: "V-02",
      fileName: "C0002.MP4",
      state: "changed",
      mismatch: { kind: "checksum" },
    },
    {
      sourceId: "v4",
      sessionId: SESSION_ID,
      label: "V-04",
      fileName: "C0003.MP4",
      state: "missing",
      mismatch: { kind: "notFound" },
    },
    {
      sourceId: "v5",
      sessionId: SESSION_ID,
      label: "V-05",
      fileName: "C0004.MP4",
      state: "missing",
      mismatch: { kind: "notFound" },
    },
  ],
  checkedAt: "2026-11-30T13:02:00Z",
};

/** Every original at its place and read in full. */
const IN_ORDER: ProjectOriginals = {
  ...AT_RISK,
  folders: AT_RISK.folders.map((folder) => ({ ...folder, missingCount: 0, changedCount: 0 })),
  atRisk: [],
};

/** Just opened: sizes are right, no checksum compared yet. */
export const UNCHECKED: ProjectOriginals = {
  ...IN_ORDER,
  folders: IN_ORDER.folders.map((folder) => ({ ...folder, uncheckedCount: folder.fileCount })),
  checkedAt: null,
};

/** Names that end in a number of their own, at a length where a narrow column would push just that to a new line. */
const PROJECT_WITH_SESSION_SERIES = nameSessions(
  "Morgenbegehung Tag 1",
  "Morgenbegehung Tag 2",
  "Morgenbegehung Tag 3",
);
/** The same beside a name that needs several lines. */
const PROJECT_WITH_LONG_SESSION_NAME = nameSessions(
  "Biberbeobachtung Tag 1",
  "Biberbeobachtung Tag 2",
  "Begehung des Ufers mit der Naturschutzgruppe, Nachmittag 3",
);
/** Folders with short and long paths beside the names of such sessions. */
const FOLDERS_OF_SESSION_SERIES: ProjectOriginals = {
  ...UNCHECKED,
  folders: [
    { path: "/Users/mira/Downloads", sessionId: SESSION_ID },
    { path: "/Volumes/FELD-SSD-B/biberbeobachtung/2026_10_03/Android", sessionId: "session-2" },
    {
      path: "/Volumes/FELD-SSD-B/biberbeobachtung/2026_10_03/K007_Uferkamera_Panasonic/PRIVATE/AVCHD/BDMV/STREAM",
      sessionId: "session-3",
    },
  ].map(({ path, sessionId }) => ({
    path,
    sessionIds: [sessionId],
    fileCount: 27,
    missingCount: 0,
    changedCount: 0,
    uncheckedCount: 27,
  })),
};

/** A search in a new folder that found V-04 and passed over a file of the same name for V-05. */
export const SEARCHED: OriginalsSearchResult = {
  relinked: [{ label: "V-04", path: "/Volumes/Feld-SSD-neu/2026-09-14_Gehege/C0003.MP4" }],
  rejected: [{ label: "V-05", path: "/Volumes/Feld-SSD-neu/Kopien/C0004.MP4", reason: { kind: "checksum" } }],
  stillMissing: ["V-05"],
  scannedCount: 1_284,
  truncated: false,
};
/** The originals after that search: V-04 is back. */
export const AFTER_SEARCH: ProjectOriginals = {
  ...AT_RISK,
  folders: AT_RISK.folders.map((folder, index) => (index === 0 ? { ...folder, missingCount: 1 } : folder)),
  atRisk: AT_RISK.atRisk.filter((file) => file.sourceId !== "v4"),
};

/** The states, in the order in which the work meets them. */
export const PROJECT_ORIGINALS_STATES: readonly GalleryState[] = [
  {
    id: "project-originals",
    design: "projekt-originale",
    group: "project",
    title: "“Projekt und Datensatz”: originals, one changed and two not found",
    render: showApp(ORIGINALS_PATH, { getProjectOriginals: async () => AT_RISK }),
  },
  {
    id: "project-originals-unchecked",
    group: "project",
    title: "“Projekt und Datensatz”: originals just after opening, only the sizes compared",
    render: showApp(ORIGINALS_PATH, { getProjectOriginals: async () => UNCHECKED }),
  },
  {
    id: "project-originals-session-names",
    group: "project",
    title: "“Projekt und Datensatz”: originals of sessions named as a series, beside short and long paths",
    render: showApp(ORIGINALS_PATH, {
      getCurrentProject: async () => PROJECT_WITH_SESSION_SERIES,
      getProjectOriginals: async () => FOLDERS_OF_SESSION_SERIES,
    }),
  },
  {
    id: "project-originals-long-session-name",
    group: "project",
    title: "“Projekt und Datensatz”: originals, one session with a long name",
    render: showApp(ORIGINALS_PATH, {
      getCurrentProject: async () => PROJECT_WITH_LONG_SESSION_NAME,
      getProjectOriginals: async () => FOLDERS_OF_SESSION_SERIES,
    }),
  },
  {
    id: "project-log-session-names",
    group: "project",
    title: "“Projekt und Datensatz”: change log of sessions named as a series",
    render: showApp("/project/log", {
      getCurrentProject: async () => PROJECT_WITH_SESSION_SERIES,
      changeLog: async () => CHANGE_LOG,
    }),
  },
  {
    id: "project-originals-checking",
    group: "project",
    title: "“Projekt und Datensatz”: every original is read again, 12 of 27",
    render: showApp(ORIGINALS_PATH, {
      getProjectOriginals: async () => UNCHECKED,
      getFileCheckRun: async () => ({
        sessionId: null,
        task: "checking",
        progress: { phase: "checking", done: 11, total: 27, fileName: "C0011.MP4" },
        cancelling: false,
      }),
    }),
  },
  {
    id: "project-originals-searched",
    group: "project",
    title: "“Projekt und Datensatz”: what a search in a new folder came to",
    render: showAfterSteps(
      [{ click: "main section header button:nth-of-type(2)" }],
      showApp(ORIGINALS_PATH, {
        getProjectOriginals: async () => AT_RISK,
        searchProjectOriginals: async () => ({ originals: AFTER_SEARCH, originalsSearchResult: SEARCHED }),
      }),
    ),
  },
  {
    id: "project-originals-in-order",
    group: "project",
    title: "“Projekt und Datensatz”: every original in order after a full check",
    render: showApp(ORIGINALS_PATH, { getProjectOriginals: async () => IN_ORDER }),
  },
  {
    id: "project-originals-empty",
    group: "project",
    title: "“Projekt und Datensatz”: a project without originals",
    render: showApp(ORIGINALS_PATH, {
      getProjectOriginals: async () => ({ total: 0, folders: [], atRisk: [], checkedAt: null }),
    }),
  },
];

/** The gallery's project with other names for its sessions, in their order. */
function nameSessions(...titles: readonly [string, string, string]): ProjectInfo {
  return {
    ...PROJECT,
    sessions: PROJECT.sessions.map((session, sessionIndex) => ({
      ...session,
      title: titles[sessionIndex] ?? session.title,
    })),
  };
}
