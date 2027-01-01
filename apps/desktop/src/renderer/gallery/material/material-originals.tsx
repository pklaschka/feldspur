/**
 * States of the gallery for the originals in the room “Material”: missing and changed originals, a
 * check while it runs and after it found everything in order, what a search in a folder came to, and a video in the
 * lightbox whose original is missing.
 */
import type { FileCheckRun, OriginalsSearchResult, SessionView } from "../../../shared/api/index.ts";
import { showAfterSteps, showApp } from "../acting.tsx";
import { SESSION_ID, SESSION_VIEW } from "../fixtures/index.ts";
import { getFileEntrySelector, getFileMenuSelector } from "../material-selectors.ts";
import { withUnreadableMedia } from "../timeline/index.ts";
import type { GalleryState } from "../galleryState.ts";

const ROOM = `/session/${SESSION_ID}/material`;

/** A check of the session's originals at the seventh of 23 files. */
const CHECKING: FileCheckRun = {
  sessionId: SESSION_ID,
  task: "checking",
  progress: { phase: "checking", done: 6, total: 23, fileName: "C0002.MP4" },
  cancelling: false,
};
/** “Originale prüfen” above the list, and “Originale suchen…” in the note about originals not at their place. */
const CHECK_SELECTOR = "[data-dropzone] span > button:nth-of-type(1)";
const SEARCH_SELECTOR = "[data-dropzone] svg + div + div > button";
/** The session with every original back at its place and unchanged. */
const ALL_THERE = {
  ...SESSION_VIEW,
  sources: SESSION_VIEW.sources.map((source) => ({ ...source, file: "ok" as const })),
};
/** The session with one original changed since collecting, besides the two that are missing. */
const ONE_CHANGED = {
  ...SESSION_VIEW,
  sources: SESSION_VIEW.sources.map((source) =>
    source.id === "v2" ? { ...source, file: "changed" as const } : source,
  ),
};
/** The video that is in the lightbox. */
const VIDEO_ID = "v2";
/** The session with a video whose original is not at its place. */
const VIEW_WITH_MISSING_VIDEO: SessionView = {
  ...SESSION_VIEW,
  sources: SESSION_VIEW.sources.map((source) => (source.id === VIDEO_ID ? { ...source, file: "missing" } : source)),
};
/** A search that found V-04 and passed over a file of the same name for V-05. */
const SEARCHED: OriginalsSearchResult = {
  relinked: [{ label: "V-04", path: "/Volumes/Feld-SSD-neu/2026-09-14_Markt/C0003.MP4" }],
  rejected: [{ label: "V-05", path: "/Volumes/Feld-SSD-neu/Kopien/C0004.MP4", reason: { kind: "checksum" } }],
  stillMissing: ["V-05"],
  scannedCount: 1_284,
  truncated: false,
};
const AFTER_SEARCH = {
  ...SESSION_VIEW,
  sources: SESSION_VIEW.sources.map((source) => (source.id === "v4" ? { ...source, file: "ok" as const } : source)),
};

/** The originals: checking them, searching a folder, what the room says before and after. */
export const ORIGINALS_STATES: readonly GalleryState[] = [
  {
    id: "material-originals-changed",
    group: "rooms/material",
    title: "Material: two originals missing and one changed",
    render: showApp(ROOM, { getSession: async () => ONE_CHANGED }),
  },
  {
    id: "material-originals-checking",
    group: "rooms/material",
    title: "Material: every original is read again, seven of 23",
    // The main process says what runs; the room only shows it.
    render: showApp(ROOM, { getFileCheckRun: async () => CHECKING }),
  },
  {
    id: "material-originals-all-there",
    group: "rooms/material",
    title: "Material: after the check, every original is there and unchanged",
    render: showAfterSteps(
      [{ click: CHECK_SELECTOR }],
      showApp(ROOM, {
        getSession: async () => ALL_THERE,
        checkOriginals: async () => ({ checks: [], blocking: [], warnings: [] }),
      }),
    ),
  },
  {
    id: "material-originals-searched",
    group: "rooms/material",
    title: "Material: a search found one original and passed over a file of the same name",
    render: showAfterSteps(
      [{ click: SEARCH_SELECTOR }],
      showApp(ROOM, {
        searchOriginals: async () => ({ sessionView: AFTER_SEARCH, originalsSearchResult: SEARCHED }),
      }),
    ),
  },
  {
    id: "material-file-video-lightbox-missing",
    group: "rooms/material",
    title:
      "Material: a video in the lightbox whose original is missing: the stage says why, with “Originale suchen…” and “Erneut laden”; seek bar and buttons are gone",
    render: withUnreadableMedia(
      showAfterSteps(
        [{ click: getFileMenuSelector(VIDEO_ID) }, { click: getFileEntrySelector(VIDEO_ID, 1) }],
        showApp(ROOM, { getSession: async () => VIEW_WITH_MISSING_VIDEO }),
      ),
    ),
  },
];
