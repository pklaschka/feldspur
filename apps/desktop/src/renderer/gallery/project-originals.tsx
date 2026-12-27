/**
 * States of the gallery for the part “Originaldateien” of “Projekt und Datensatz”: one changed and two missing
 * originals, everything in order after a full check, a check while it runs, what a search came to, and a project
 * without originals.
 */
import type { OriginalsSearchResult, ProjectOriginals } from "../../shared/api.ts";
import { showAfterSteps, showApp } from "./acting.tsx";
import { SESSION_ID } from "./fixtures.ts";
import type { GalleryState } from "./states.tsx";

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
