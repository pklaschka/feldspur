/**
 * States of the gallery for the room “Material” (stage 3 of the implementation plan, #251): the list of devices and
 * files as it opens, filtered, with a device's photos unfolded, with a file the address points at, empty, and
 * while and after collecting.
 */
import type { Collecting, ImportResult } from "../../shared/api.ts";
import type { Platform } from "../platform/index.ts";
import { showAfterSteps, showApp } from "./acting.tsx";
import { SESSION_ID, VIEW } from "./fixtures.ts";
import { ORIGINALS_STATES } from "./material-originals.tsx";
import { WITH_OTHER_DAY, WITH_REMARKS } from "./material-results.ts";
import { RESEARCHERS } from "./researchers.tsx";
import type { GalleryState } from "./states.tsx";

const ROOM = `/session/${SESSION_ID}/material`;
/** A filter above the list by its position, and the link that unfolds a device's photos. */
const filter = (position: number) => `main [role="radiogroup"] label:nth-of-type(${position}) input`;
const UNFOLD_SELECTOR = 'main section p button[aria-expanded="false"]';

/** “Dateien einsammeln…” in the empty room. */
const COLLECT_SELECTOR = "[data-dropzone] button";
/** “Ordner einsammeln…” above the list, after “Originale prüfen”. */
const COLLECT_MORE_SELECTOR = "[data-dropzone] span > button:nth-of-type(2)";
const NO_FILES = { ...VIEW, rows: [], allDevices: [], devices: [] };
/** A long day: 480 files, as many as a busy field day with several cameras brings (for “Harden”: long lists). */
const MANY_FILES = {
  ...VIEW,
  rows: Array.from({ length: 480 }, (_, index) => {
    const row = VIEW.rows[index % VIEW.rows.length]!;
    return { ...row, id: `${row.id}-${index}`, label: `${row.label}-${index}`, fileName: `${index}-${row.fileName}` };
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
    kinds: { video: 1, photo: 2 },
    devices: 1,
    fromPlainDateTimeMs: null,
    toPlainDateTimeMs: null,
    durationMs: 0,
  },
};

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

/** The menu of the third device (the phone) and one of its entries by position. */
const DEVICE_MENU = 'main section:nth-of-type(3) header button[aria-haspopup="menu"]';
const getDeviceEntrySelector = (position: number) =>
  `main section:nth-of-type(3) header [role="menu"] [role="menuitem"]:nth-of-type(${position})`;
const withResearchers = { researchers: async () => RESEARCHERS };

/** A device's menu and what its entries open. */
const DEVICE_STATES: readonly GalleryState[] = [
  {
    id: "material-device-menu",
    group: "rooms/material",
    title: "Material: the menu of a device",
    render: showAfterSteps([{ click: DEVICE_MENU }], showApp(ROOM)),
  },
  {
    id: "material-device-renaming",
    group: "rooms/material",
    title: "Material: a device is being renamed",
    render: showAfterSteps([{ click: DEVICE_MENU }, { click: getDeviceEntrySelector(1) }], showApp(ROOM)),
  },
  {
    id: "material-device-person",
    group: "rooms/material",
    title: "Material: naming who carried a device",
    render: showAfterSteps(
      [{ click: DEVICE_MENU }, { click: getDeviceEntrySelector(2) }],
      showApp(ROOM, withResearchers),
    ),
  },
  {
    id: "material-device-nobody",
    group: "rooms/material",
    title: "Material: naming who carried a device, in a project without researchers",
    render: showAfterSteps([{ click: DEVICE_MENU }, { click: getDeviceEntrySelector(2) }], showApp(ROOM)),
  },
  {
    id: "material-device-clock",
    group: "rooms/material",
    title: "Material: time zone of a device whose files carry UTC timestamps",
    render: showAfterSteps([{ click: DEVICE_MENU }, { click: getDeviceEntrySelector(3) }], showApp(ROOM)),
  },
  {
    id: "material-device-date",
    group: "rooms/material",
    title: "Material: the clock of a device stood on a wrong day",
    render: showAfterSteps(
      [
        { click: DEVICE_MENU },
        { click: getDeviceEntrySelector(4) },
        { type: "2026-09-16", into: "dialog[open] input[type=date]" },
      ],
      showApp(ROOM),
    ),
  },
  {
    id: "material-device-merge",
    group: "rooms/material",
    title: "Material: merging a device with another, sent without a choice",
    render: showAfterSteps(
      [{ click: DEVICE_MENU }, { click: getDeviceEntrySelector(5) }, { click: 'dialog[open] button[type="submit"]' }],
      showApp(ROOM),
    ),
  },
];

/** The menu of a file by its id in the fixture, and one of its entries by position. */
const getFileMenuSelector = (id: string) => `main #file-${id} button[aria-haspopup="menu"]`;
const getFileEntrySelector = (id: string, position: number) =>
  `main #file-${id} [role="menu"] [role="menuitem"]:nth-of-type(${position})`;
const SEND = 'dialog[open] button[type="submit"]';

/** A file's menu and what its entries open. */
const FILE_STATES: readonly GalleryState[] = [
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
        { click: getFileEntrySelector("v2", 2) },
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
      [{ click: getFileMenuSelector("f14") }, { click: getFileEntrySelector("f14", 3) }],
      showApp(ROOM),
    ),
  },
  {
    id: "material-file-follows",
    group: "rooms/material",
    title: "Material: choosing the recording another continues, sent without a choice",
    render: showAfterSteps(
      [{ click: getFileMenuSelector("v2") }, { click: getFileEntrySelector("v2", 3) }, { click: SEND }],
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
    group: "rooms/material",
    title: "Material: entering a time of day for a photo that has none",
    render: showAfterSteps(
      [
        { click: "main #file-f14 td button:first-of-type" },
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
      [{ click: getFileMenuSelector("v2") }, { click: getFileEntrySelector("v2", 1) }, { click: SEND }],
      showApp(ROOM),
    ),
  },
];

/** The box that chooses a file, by the file's id in the fixture. */
const getFileCheckboxSelector = (id: string) => `main #file-${id} input[type="checkbox"]`;

/** Several files chosen, and what the bar offers for them. */
const CHOSEN_STATES: readonly GalleryState[] = [
  {
    id: "material-chosen",
    group: "rooms/material",
    title: "Material: three files of two devices are chosen",
    render: showAfterSteps(
      [
        { click: getFileCheckboxSelector("v1") },
        { click: getFileCheckboxSelector("v2") },
        { click: getFileCheckboxSelector("f14") },
      ],
      showApp(ROOM),
    ),
  },
  {
    id: "material-chosen-dragging",
    group: "rooms/material",
    title: "Material: a file that was not chosen is dragged; the bar offers a new device",
    render: showAfterSteps([{ click: getFileCheckboxSelector("v1") }, { dragStart: "main #file-v2" }], showApp(ROOM)),
  },
  {
    id: "material-chosen-photos",
    group: "rooms/material",
    title: "Material: photos are chosen and can become diary pages; the list of devices is open",
    render: showAfterSteps(
      [
        { click: UNFOLD_SELECTOR },
        { click: 'main section:nth-of-type(4) thead input[type="checkbox"]' },
        { click: 'main section[aria-label] button[aria-haspopup="menu"]' },
      ],
      showApp(ROOM),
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
    id: "material-pointed-at",
    group: "rooms/material",
    title: "Material: the address points at a file (search, “Zeigen”)",
    render: showApp(`${ROOM}?source=f12`),
  },
  ...DEVICE_STATES,
  ...FILE_STATES,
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
    group: "rooms/material",
    title: "Material: nothing collected yet",
    render: showApp(ROOM, { getSession: async () => NO_FILES }),
  },
  {
    id: "material-collecting-search",
    group: "rooms/material",
    title: "Material: collecting into an empty session, still searching for files",
    render: showApp(ROOM, { getSession: async () => NO_FILES, ...getCollectingCalls(null) }),
  },
  {
    id: "material-collecting",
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
    render: showAfterSteps([{ click: COLLECT_SELECTOR }], showApp(ROOM, getCollectedCalls(WITH_OTHER_DAY))),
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
