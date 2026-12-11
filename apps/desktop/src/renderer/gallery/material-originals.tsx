/**
 * States of the gallery for the originals in the room “Material” (stage 3, #251): missing and changed originals, a
 * check while it runs and after it found everything in order, and what a search in a folder came to.
 */
import type { OriginalsProgress, OriginalsSearch } from "../../shared/api.ts";
import { after, app } from "./acting.tsx";
import { SESSION_ID, VIEW } from "./fixtures.ts";
import type { GalleryState } from "./states.tsx";

const ROOM = `/session/${SESSION_ID}/material`;
const NEVER = new Promise<never>(() => {});

/** “Originale prüfen” above the list, and “Originale suchen…” in the note about originals not at their place. */
const CHECK_SELECTOR = "[data-dropzone] span > button:nth-of-type(1)";
const SEARCH_SELECTOR = "[data-dropzone] svg + div + div > button";
/** The session with every original back at its place and unchanged. */
const ALL_THERE = { ...VIEW, rows: VIEW.rows.map((row) => ({ ...row, file: "ok" as const })) };
/** The session with one original changed since collecting, besides the two that are missing. */
const ONE_CHANGED = {
  ...VIEW,
  rows: VIEW.rows.map((row) => (row.id === "v2" ? { ...row, file: "changed" as const } : row)),
};
/** A search that found V-04 and passed over a file of the same name for V-05. */
const SEARCHED: OriginalsSearch = {
  relinked: [{ label: "V-04", path: "/Volumes/Feld-SSD-neu/2026-09-14_Markt/C0003.MP4" }],
  rejected: [{ label: "V-05", path: "/Volumes/Feld-SSD-neu/Kopien/C0004.MP4", reason: { kind: "checksum" } }],
  stillOpen: ["V-05"],
  scanned: 1_284,
  truncated: false,
};
const AFTER_SEARCH = {
  ...VIEW,
  rows: VIEW.rows.map((row) => (row.id === "v4" ? { ...row, file: "ok" as const } : row)),
};

/** The originals: checking them, searching a folder, what the room says before and after. */
export const ORIGINALS_STATES: readonly GalleryState[] = [
  {
    id: "material-originals-changed",
    group: "rooms/material",
    title: "Material: two originals missing and one changed",
    render: app(ROOM, { getSession: async () => ONE_CHANGED }),
  },
  {
    id: "material-originals-checking",
    group: "rooms/material",
    title: "Material: every original is read again, seven of 23",
    render: after(
      [{ click: CHECK_SELECTOR }],
      app(ROOM, {
        checkOriginals: () => NEVER,
        onOriginalsProgress: (report) => {
          const progress = { sessionId: SESSION_ID, phase: "check", done: 7, total: 23, fileName: "C0002.MP4" };
          setTimeout(() => report(progress as OriginalsProgress), 0);
          return () => {};
        },
      }),
    ),
  },
  {
    id: "material-originals-all-there",
    group: "rooms/material",
    title: "Material: after the check, every original is there and unchanged",
    render: after(
      [{ click: CHECK_SELECTOR }],
      app(ROOM, {
        getSession: async () => ALL_THERE,
        checkOriginals: async () => ({ checks: [], blocking: [], warnings: [] }),
        onOriginalsProgress: () => () => {},
      }),
    ),
  },
  {
    id: "material-originals-searched",
    group: "rooms/material",
    title: "Material: a search found one original and passed over a file of the same name",
    render: after(
      [{ click: SEARCH_SELECTOR }],
      app(ROOM, {
        searchOriginals: async () => ({ view: AFTER_SEARCH, result: SEARCHED }),
        onOriginalsProgress: () => () => {},
      }),
    ),
  },
];
