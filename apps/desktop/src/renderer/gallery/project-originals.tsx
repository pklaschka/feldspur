/**
 * States of the gallery for the part “Originaldateien” of “Projekt und Datensatz”: one changed and two missing
 * originals, everything in order after a full check, a check while it runs, what a search came to, and a project
 * without originals.
 */
import type { OriginalsProgress, OriginalsSearch, ProjectOriginals } from "../../shared/api.ts";
import { after, app } from "./acting.tsx";
import { SESSION_ID } from "./fixtures.ts";
import type { GalleryState } from "./states.tsx";

const PART = "/project/originals";
const NEVER = new Promise<never>(() => {});
const SSD = "/Volumes/Feld-SSD/Zoo";
/** “Alle Prüfsummen prüfen” at the top of the sheet. */
const CHECK = "main section header button:nth-of-type(1)";

/** Three folders: the first day's with one changed and two missing files, the second's in order, the diary's. */
export const AT_RISK: ProjectOriginals = {
  total: 27,
  folders: [
    { dir: `${SSD}/2026-09-14_Gehege`, sessionIds: [SESSION_ID], files: 12, missing: 2, changed: 1, unchecked: 0 },
    { dir: `${SSD}/2026-09-15_Gehege`, sessionIds: ["session-2"], files: 9, missing: 0, changed: 0, unchecked: 0 },
    {
      dir: "~/Forschung/Zoo/Tagebuch",
      sessionIds: [SESSION_ID, "session-2", "session-3"],
      files: 6,
      missing: 0,
      changed: 0,
      unchecked: 0,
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
  folders: AT_RISK.folders.map((folder) => ({ ...folder, missing: 0, changed: 0 })),
  atRisk: [],
};

/** Just opened: sizes are right, no checksum compared yet. */
export const UNCHECKED: ProjectOriginals = {
  ...IN_ORDER,
  folders: IN_ORDER.folders.map((folder) => ({ ...folder, unchecked: folder.files })),
  checkedAt: null,
};

/** A search in a new folder that found V-04 and passed over a file of the same name for V-05. */
export const SEARCHED: OriginalsSearch = {
  relinked: [{ label: "V-04", path: "/Volumes/Feld-SSD-neu/2026-09-14_Gehege/C0003.MP4" }],
  rejected: [{ label: "V-05", path: "/Volumes/Feld-SSD-neu/Kopien/C0004.MP4", reason: { kind: "checksum" } }],
  stillOpen: ["V-05"],
  scanned: 1_284,
  truncated: false,
};
/** The originals after that search: V-04 is back. */
export const AFTER_SEARCH: ProjectOriginals = {
  ...AT_RISK,
  folders: AT_RISK.folders.map((folder, at) => (at === 0 ? { ...folder, missing: 1 } : folder)),
  atRisk: AT_RISK.atRisk.filter((file) => file.sourceId !== "v4"),
};

/** The states, in the order in which the work meets them. */
export const PROJECT_ORIGINALS_STATES: readonly GalleryState[] = [
  {
    id: "project-originals",
    group: "project",
    title: "“Projekt und Datensatz”: originals, one changed and two not found",
    render: app(PART, { projectOriginals: async () => AT_RISK }),
  },
  {
    id: "project-originals-unchecked",
    group: "project",
    title: "“Projekt und Datensatz”: originals just after opening, only the sizes compared",
    render: app(PART, { projectOriginals: async () => UNCHECKED }),
  },
  {
    id: "project-originals-checking",
    group: "project",
    title: "“Projekt und Datensatz”: every original is read again, 12 of 27",
    render: after(
      [{ click: CHECK }],
      app(PART, {
        projectOriginals: async () => UNCHECKED,
        checkProjectOriginals: () => NEVER,
        onOriginalsProgress: (report) => {
          const progress = { sessionId: "session-2", phase: "check", done: 11, total: 27, fileName: "C0011.MP4" };
          setTimeout(() => report(progress as OriginalsProgress), 0);
          return () => {};
        },
      }),
    ),
  },
  {
    id: "project-originals-searched",
    group: "project",
    title: "“Projekt und Datensatz”: what a search in a new folder came to",
    render: after(
      [{ click: "main section header button:nth-of-type(2)" }],
      app(PART, {
        projectOriginals: async () => AT_RISK,
        searchProjectOriginals: async () => ({ originals: AFTER_SEARCH, result: SEARCHED }),
        onOriginalsProgress: () => () => {},
      }),
    ),
  },
  {
    id: "project-originals-in-order",
    group: "project",
    title: "“Projekt und Datensatz”: every original in order after a full check",
    render: app(PART, { projectOriginals: async () => IN_ORDER }),
  },
  {
    id: "project-originals-empty",
    group: "project",
    title: "“Projekt und Datensatz”: a project without originals",
    render: app(PART, { projectOriginals: async () => ({ total: 0, folders: [], atRisk: [], checkedAt: null }) }),
  },
];
