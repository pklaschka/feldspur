/**
 * States of the gallery for the room “Material”: the list of devices and
 * files as it opens, filtered, with a device's photos unfolded, with a file the address points at, empty, and
 * while and after collecting.
 */
import type { Collecting, ImportResult } from "../../../shared/api.ts";
import type { Platform } from "../../platform/index.ts";
import { showAfterSteps, showApp } from "../acting.tsx";
import { SESSION_ID, SESSION_VIEW, VIEW_WITH_PHOTO_STACK } from "../fixtures.ts";
import { CHOSEN_STATES } from "./material-chosen.tsx";
import { DEVICE_STATES } from "./material-devices.tsx";
import { FILE_DETAILS_STATES } from "./material-file-details.tsx";
import {
  getFileEntrySelector,
  getFileMenuSelector,
  MATERIAL_ROOM_PATH as ROOM,
  UNFOLD_SELECTOR,
} from "./material-selectors.ts";
import { ORIGINALS_STATES } from "./material-originals.tsx";
import { WITH_OTHER_DATE, WITH_REMARKS } from "./material-results.ts";
import type { GalleryState } from "../states.tsx";
import { VIEW_WITH_ENTERED_TIMES } from "../timeline/timeline-inspector.tsx";
import { withScanPictures } from "../timeline/timeline-diary.tsx";
import { withPlayableRecordings } from "../timeline/timeline-media.tsx";

/** “Dateien einsammeln…” in the empty room. */
const COLLECT_SELECTOR = "[data-dropzone] button";
/** “Ordner einsammeln…” above the list, after “Originale prüfen”. */
const COLLECT_MORE_SELECTOR = "[data-dropzone] span > button:nth-of-type(2)";
const NO_FILES = { ...SESSION_VIEW, sources: [], allDevices: [], devices: [] };
/** A long day: 480 files, as many as a busy field day with several cameras brings (for “Harden”: long lists). */
const MANY_FILES = {
  ...SESSION_VIEW,
  sources: Array.from({ length: 480 }, (_, copyIndex) => {
    const source = SESSION_VIEW.sources[copyIndex % SESSION_VIEW.sources.length]!;
    return {
      ...source,
      id: `${source.id}-${copyIndex}`,
      label: `${source.label}-${copyIndex}`,
      fileName: `${copyIndex}-${source.fileName}`,
    };
  }),
};

/** How far the main process has come while it reads the files. */
const READING: Collecting["progress"] = {
  phase: "reading",
  done: 3,
  total: 5,
  bytesDone: 1_840_000_000,
  bytesTotal: 2_950_000_000,
  path: "/Volumes/Feld/2026-09-14/PXL_20260914_102412.mp4",
  reused: 0,
  bytesReused: 0,
  found: {
    fileCountBySourceKind: { video: 1, photo: 2 },
    devices: 1,
    startPlainDateTimeMs: null,
    endPlainDateTimeMs: null,
    durationMs: 0,
  },
};

const SEND = 'dialog[open] button[type="submit"]';

/** A file's menu and what its entries open, and the larger preview of an image. */
const FILE_STATES: readonly GalleryState[] = [
  {
    id: "material-file-picture-preview",
    group: "rooms/material",
    title: "Material: the larger preview of a photo, as while the pointer rests on its file name",
    // The address points at the photo, so its row is in view.
    render: showAfterSteps(
      [{ showPopover: "main #file-f14 figure[popover]" }],
      withScanPictures(showApp(`${ROOM}?source=f14`)),
    ),
  },
  {
    id: "material-file-menu",
    group: "rooms/material",
    title: "Material: the menu of a photo without a time of day",
    render: showAfterSteps([{ click: getFileMenuSelector("f14") }], showApp(ROOM)),
  },
  {
    id: "material-file-menu-recording",
    group: "rooms/material",
    title: "Material: the menu of a recording that continues another",
    render: showAfterSteps([{ click: getFileMenuSelector("v5") }], showApp(ROOM)),
  },
  {
    id: "material-file-move",
    group: "rooms/material",
    title: "Material: putting a file under a new device, sent without a name",
    render: showAfterSteps(
      [
        { click: getFileMenuSelector("v2") },
        { click: getFileEntrySelector("v2", 4) },
        { click: "dialog[open] fieldset label:last-of-type input" },
        { click: SEND },
      ],
      showApp(ROOM),
    ),
  },
  {
    id: "material-file-page",
    group: "rooms/material",
    title: "Material: choosing the page an image belongs to",
    render: showAfterSteps(
      [{ click: getFileMenuSelector("f14") }, { click: getFileEntrySelector("f14", 6) }],
      showApp(ROOM),
    ),
  },
  {
    id: "material-file-stack",
    group: "rooms/material",
    title: "Material: choosing the photo another one is stacked onto",
    render: showAfterSteps(
      [{ click: getFileMenuSelector("f14") }, { click: getFileEntrySelector("f14", 5) }],
      showApp(ROOM),
    ),
  },
  {
    id: "material-file-stacked",
    group: "rooms/material",
    title: "Material: a photo in the stack of another one, below it, its menu open",
    render: showAfterSteps(
      [{ click: UNFOLD_SELECTOR }, { click: getFileMenuSelector("f3") }],
      showApp(ROOM, { getSession: async () => VIEW_WITH_PHOTO_STACK }),
    ),
  },
  {
    id: "material-file-large",
    group: "rooms/material",
    title: "Material: a photo of a stack shown large (“Groß ansehen” in its menu), with ‹ › to the others of the stack",
    render: showAfterSteps(
      [{ click: UNFOLD_SELECTOR }, { click: getFileMenuSelector("f3") }, { click: getFileEntrySelector("f3", 1) }],
      withScanPictures(showApp(ROOM, { getSession: async () => VIEW_WITH_PHOTO_STACK })),
    ),
  },
  {
    id: "material-file-large-video",
    group: "rooms/material",
    title:
      "Material: a video shown large (“Groß ansehen” in its menu) with its own playback: strip, “Abspielen”, “− 5 s”, “+ 5 s”; “Tempo” and “Ton hören von” rest",
    render: showAfterSteps(
      [{ click: getFileMenuSelector("v2") }, { click: getFileEntrySelector("v2", 1) }],
      withPlayableRecordings(showApp(ROOM)),
    ),
  },
  {
    id: "material-file-follows",
    group: "rooms/material",
    title: "Material: choosing the recording another continues, sent without a choice",
    render: showAfterSteps(
      [{ click: getFileMenuSelector("v2") }, { click: getFileEntrySelector("v2", 5) }, { click: SEND }],
      showApp(ROOM),
    ),
  },
  {
    id: "material-file-session",
    group: "rooms/material",
    title: "Material: moving a file into a new session",
    render: showAfterSteps(
      [
        { click: getFileMenuSelector("v2") },
        { click: `main #file-v2 [role="menu"] [role="menuitem"]:nth-last-of-type(2)` },
        { click: "dialog[open] fieldset label:last-of-type input" },
      ],
      showApp(ROOM),
    ),
  },
  {
    id: "material-file-time-entry",
    design: "uhrzeit-eintragen",
    group: "rooms/material",
    title: "Material: entering a time of day for a photo that has none",
    render: showAfterSteps(
      [
        { click: "main #file-f14 td span > button:first-of-type" },
        { type: "1105", into: "dialog[open] form input[type=text]" },
      ],
      showApp(ROOM),
    ),
  },
  {
    id: "material-file-time-entry-recording",
    group: "rooms/material",
    title: "Material: entering a time of day for a recording, sent without a time",
    render: showAfterSteps(
      [{ click: getFileMenuSelector("v2") }, { click: getFileEntrySelector("v2", 2) }, { click: SEND }],
      showApp(ROOM),
    ),
  },
  {
    id: "material-file-time-entry-entered-times",
    group: "rooms/material",
    title: "Material: entering a time of day for a recording that has two entered before, each with “Löschen”",
    render: showAfterSteps(
      [{ click: getFileMenuSelector("v2") }, { click: getFileEntrySelector("v2", 1) }],
      showApp(ROOM, { getSession: async () => VIEW_WITH_ENTERED_TIMES }),
    ),
  },
];

/** All states of the room “Material”. */
export const MATERIAL_STATES: readonly GalleryState[] = [
  {
    id: "material-untimed",
    group: "rooms/material",
    title: "Material: only the files without a time of day",
    render: showAfterSteps([{ click: filter(6) }], showApp(ROOM)),
  },
  {
    id: "material-unfolded",
    group: "rooms/material",
    title: "Material: a device shows all its photos",
    render: showAfterSteps([{ click: UNFOLD_SELECTOR }], showApp(ROOM)),
  },
  {
    id: "material-other-evidence",
    group: "rooms/material",
    title: "Material: a follow-up recording with two more pieces of time evidence, their list open",
    render: showAfterSteps([{ click: "main #file-v5 td:nth-of-type(5) button" }], showApp(ROOM)),
  },
  {
    id: "material-pointed-at",
    group: "rooms/material",
    title: "Material: the address points at a file (search, “Zeigen”)",
    render: showApp(`${ROOM}?source=f12`),
  },
  ...DEVICE_STATES,
  ...FILE_STATES,
  ...FILE_DETAILS_STATES,
  ...ORIGINALS_STATES,
  ...CHOSEN_STATES,
  {
    id: "material-many",
    group: "rooms/material",
    title: "Material: a long day with 480 files",
    render: showApp(ROOM, { getSession: async () => MANY_FILES }),
  },
  {
    id: "material-empty",
    design: "leer",
    group: "rooms/material",
    title: "Material: nothing collected yet",
    render: showApp(ROOM, { getSession: async () => NO_FILES }),
  },
  {
    id: "material-empty-formats",
    group: "rooms/material",
    title: "Material: nothing collected yet, with the sheet behind “Welche Formate gehen?”",
    render: showAfterSteps(
      [{ click: "main [command=toggle-popover]" }],
      showApp(ROOM, { getSession: async () => NO_FILES }),
    ),
  },
  {
    id: "material-collecting-search",
    group: "rooms/material",
    title: "Material: collecting into an empty session, still searching for files",
    render: showApp(ROOM, { getSession: async () => NO_FILES, ...getCollectingCalls(null) }),
  },
  {
    id: "material-collecting",
    design: "material-import",
    group: "rooms/material",
    title: "Material: collecting, three of five files read (with the card in the bar)",
    render: showApp(ROOM, getCollectingCalls(READING)),
  },
  {
    id: "material-collected",
    group: "rooms/material",
    title: "Material: collected, two files unreadable and one without a time of day",
    render: showAfterSteps([{ click: COLLECT_MORE_SELECTOR }], showApp(ROOM, getCollectedCalls(WITH_REMARKS))),
  },
  {
    id: "material-collected-days",
    group: "rooms/material",
    title: "Material: collected, three of the new files are from the day after the session",
    render: showAfterSteps([{ click: COLLECT_SELECTOR }], showApp(ROOM, getCollectedCalls(WITH_OTHER_DATE))),
  },
  {
    id: "material-cancelled",
    group: "rooms/material",
    title: "Material: collecting cancelled",
    render: showAfterSteps(
      [{ click: COLLECT_MORE_SELECTOR }],
      showApp(ROOM, getCollectedCalls({ cancelled: { read: 3, total: 5 } })),
    ),
  },
];

/** A filter above the list by its position. */
function filter(position: number) {
  return `main fieldset label:nth-of-type(${position}) input`;
}

/** The main process is collecting into the session and stands at `progress` (or still searches for files). */
function getCollectingCalls(progress: Collecting["progress"]): Partial<Platform> {
  return { getCollecting: async () => ({ sessionId: SESSION_ID, progress, cancelling: false }) };
}

/** A collecting run that the click on “wählen…” starts and that ends at once with `result`. */
function getCollectedCalls(result: ImportResult): Partial<Platform> {
  return {
    pickFiles: async () => ["/Volumes/Feld"],
    importPaths: async () => result,
  };
}
