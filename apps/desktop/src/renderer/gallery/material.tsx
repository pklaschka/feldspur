/**
 * States of the gallery for the room “Material” (stage 3 of the implementation plan, #251): the list of devices and
 * files as it opens, filtered, with a device's photos unfolded, with a file the address points at, empty, and
 * while and after collecting.
 */
import type { WireError } from "@feldspur/core/errors";
import type { ImportProgress, ImportResult } from "../../shared/api.ts";
import type { Platform } from "../platform/index.ts";
import { after, app } from "./acting.tsx";
import { SESSION_ID, VIEW } from "./fixtures.ts";
import { ORIGINALS_STATES } from "./material-originals.tsx";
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
const NEVER = new Promise<never>(() => {});
const NO_FILES = { ...VIEW, rows: [], allDevices: [], devices: [] };

/** A report of the main process while it reads the files. */
const READING: ImportProgress = {
  sessionId: SESSION_ID,
  phase: "reading",
  done: 3,
  total: 5,
  bytesDone: 1_840_000_000,
  bytesTotal: 2_950_000_000,
  path: "/Volumes/Feld/2026-09-14/PXL_20260914_102412.mp4",
  reused: 0,
  bytesReused: 0,
  found: { kinds: { video: 1, photo: 2 }, devices: 1, fromMs: null, toMs: null, durationMs: 0 },
};

/** A collection that the click on “wählen…” starts and that then stands at `progress` (or still searches). */
function collecting(progress: ImportProgress | null): Partial<Platform> {
  return {
    pickFiles: async () => ["/Volumes/Feld/2026-09-14"],
    importPaths: () => NEVER,
    onImportProgress: (report) => {
      if (progress) setTimeout(() => report(progress), 0);
      return () => {};
    },
  };
}

/** A collection that the click on “wählen…” starts and that ends at once with `result`. */
function collected(result: ImportResult): Partial<Platform> {
  return {
    pickFiles: async () => ["/Volumes/Feld"],
    importPaths: async () => result,
    onImportProgress: () => () => {},
  };
}

const unreadable = (fileName: string, code: string, message: string): WireError => ({
  code: "media/import.fileUnreadable",
  origin: "media/import",
  kind: "outside",
  params: { fileName },
  message: `media/import.fileUnreadable ${JSON.stringify({ fileName })}`,
  cause: { name: "Error", message: `${code}: ${message}`, code },
});

/** Five files taken over, two skipped, and one about which something stayed unknown. */
const WITH_REMARKS: ImportResult = {
  added: 5,
  duplicates: 1,
  relinked: 0,
  found: { kinds: { video: 1, photo: 4 }, devices: 1, fromMs: 37_142_000, toMs: 37_900_000, durationMs: 448_000 },
  warnings: [{ fileName: "IMG_0234.jpg", kind: "noTime" }],
  skipped: {
    code: "main/ipc/sessions.filesSkipped",
    origin: "main/ipc/sessions",
    kind: "outside",
    params: { count: 2, total: 7 },
    message: 'main/ipc/sessions.filesSkipped {"count":2,"total":7} [2 Einzelfehler]',
    channel: "session:import",
    errors: [
      unreadable("IMG_0418.HEIC", "EINVAL", "unsupported format"),
      unreadable("DSC_0090.MOV", "EIO", "i/o error, read"),
    ],
  },
  otherDays: [],
  view: VIEW,
};

/** Three photos taken over that the camera dates to the day after the session. */
const WITH_OTHER_DAY: ImportResult = {
  ...WITH_REMARKS,
  added: 3,
  duplicates: 0,
  warnings: [],
  skipped: null,
  otherDays: [{ date: "2026-09-15", sourceIds: ["f9", "f14", "f10"] }],
};

/** The menu of the third device (the phone) and one of its entries by position. */
const DEVICE_MENU = 'main section:nth-of-type(3) header button[aria-haspopup="menu"]';
const deviceEntry = (position: number) =>
  `main section:nth-of-type(3) header [role="menu"] [role="menuitem"]:nth-of-type(${position})`;
const withResearchers = { researchers: async () => RESEARCHERS };

/** A device's menu and what its entries open. */
const DEVICE_STATES: readonly GalleryState[] = [
  {
    id: "material-device-menu",
    group: "rooms/material",
    title: "Material: the menu of a device",
    render: after([{ click: DEVICE_MENU }], app(ROOM)),
  },
  {
    id: "material-device-renaming",
    group: "rooms/material",
    title: "Material: a device is being renamed",
    render: after([{ click: DEVICE_MENU }, { click: deviceEntry(1) }], app(ROOM)),
  },
  {
    id: "material-device-person",
    group: "rooms/material",
    title: "Material: naming who carried a device",
    render: after([{ click: DEVICE_MENU }, { click: deviceEntry(2) }], app(ROOM, withResearchers)),
  },
  {
    id: "material-device-nobody",
    group: "rooms/material",
    title: "Material: naming who carried a device, in a project without researchers",
    render: after([{ click: DEVICE_MENU }, { click: deviceEntry(2) }], app(ROOM)),
  },
  {
    id: "material-device-clock",
    group: "rooms/material",
    title: "Material: time zone of a device whose files carry UTC timestamps",
    render: after([{ click: DEVICE_MENU }, { click: deviceEntry(3) }], app(ROOM)),
  },
  {
    id: "material-device-date",
    group: "rooms/material",
    title: "Material: the clock of a device stood on a wrong day",
    render: after(
      [
        { click: DEVICE_MENU },
        { click: deviceEntry(4) },
        { type: "2026-09-16", into: "dialog[open] input[type=date]" },
      ],
      app(ROOM),
    ),
  },
  {
    id: "material-device-merge",
    group: "rooms/material",
    title: "Material: merging a device with another, sent without a choice",
    render: after(
      [{ click: DEVICE_MENU }, { click: deviceEntry(5) }, { click: 'dialog[open] button[type="submit"]' }],
      app(ROOM),
    ),
  },
];

/** The menu of a file by its id in the fixture, and one of its entries by position. */
const fileMenu = (id: string) => `main #file-${id} button[aria-haspopup="menu"]`;
const fileEntry = (id: string, position: number) =>
  `main #file-${id} [role="menu"] [role="menuitem"]:nth-of-type(${position})`;
const SEND = 'dialog[open] button[type="submit"]';

/** A file's menu and what its entries open. */
const FILE_STATES: readonly GalleryState[] = [
  {
    id: "material-file-menu",
    group: "rooms/material",
    title: "Material: the menu of a photo without a time of day",
    render: after([{ click: fileMenu("f14") }], app(ROOM)),
  },
  {
    id: "material-file-menu-recording",
    group: "rooms/material",
    title: "Material: the menu of a recording that continues another",
    render: after([{ click: fileMenu("v5") }], app(ROOM)),
  },
  {
    id: "material-file-move",
    group: "rooms/material",
    title: "Material: putting a file under a new device, sent without a name",
    render: after(
      [
        { click: fileMenu("v2") },
        { click: fileEntry("v2", 2) },
        { click: "dialog[open] fieldset label:last-of-type input" },
        { click: SEND },
      ],
      app(ROOM),
    ),
  },
  {
    id: "material-file-page",
    group: "rooms/material",
    title: "Material: choosing the page an image belongs to",
    render: after([{ click: fileMenu("f14") }, { click: fileEntry("f14", 3) }], app(ROOM)),
  },
  {
    id: "material-file-follows",
    group: "rooms/material",
    title: "Material: choosing the recording another continues, sent without a choice",
    render: after([{ click: fileMenu("v2") }, { click: fileEntry("v2", 3) }, { click: SEND }], app(ROOM)),
  },
  {
    id: "material-file-session",
    group: "rooms/material",
    title: "Material: moving a file into a new session",
    render: after(
      [
        { click: fileMenu("v2") },
        { click: `main #file-v2 [role="menu"] [role="menuitem"]:nth-last-of-type(2)` },
        { click: "dialog[open] fieldset label:last-of-type input" },
      ],
      app(ROOM),
    ),
  },
  {
    id: "material-file-clock",
    group: "rooms/material",
    title: "Material: entering a time of day for a photo that has none",
    render: after(
      [
        { click: "main #file-f14 td button:first-of-type" },
        { type: "1105", into: "dialog[open] form input[type=text]" },
      ],
      app(ROOM),
    ),
  },
  {
    id: "material-file-clock-recording",
    group: "rooms/material",
    title: "Material: entering a time of day for a recording, sent without a time",
    render: after([{ click: fileMenu("v2") }, { click: fileEntry("v2", 1) }, { click: SEND }], app(ROOM)),
  },
];

/** The box that chooses a file, by the file's id in the fixture. */
const fileBox = (id: string) => `main #file-${id} input[type="checkbox"]`;

/** Several files chosen, and what the bar offers for them. */
const CHOSEN_STATES: readonly GalleryState[] = [
  {
    id: "material-chosen",
    group: "rooms/material",
    title: "Material: three files of two devices are chosen",
    render: after([{ click: fileBox("v1") }, { click: fileBox("v2") }, { click: fileBox("f14") }], app(ROOM)),
  },
  {
    id: "material-chosen-photos",
    group: "rooms/material",
    title: "Material: photos are chosen and can become diary pages; the list of devices is open",
    render: after(
      [
        { click: UNFOLD_SELECTOR },
        { click: 'main section:nth-of-type(3) thead input[type="checkbox"]' },
        { click: 'main section[aria-label] button[aria-haspopup="menu"]' },
      ],
      app(ROOM),
    ),
  },
];

/** All states of the room “Material”. */
export const MATERIAL_STATES: readonly GalleryState[] = [
  {
    id: "material-untimed",
    group: "rooms/material",
    title: "Material: only the files without a time of day",
    render: after([{ click: filter(6) }], app(ROOM)),
  },
  {
    id: "material-unfolded",
    group: "rooms/material",
    title: "Material: a device shows all its photos",
    render: after([{ click: UNFOLD_SELECTOR }], app(ROOM)),
  },
  {
    id: "material-pointed-at",
    group: "rooms/material",
    title: "Material: the address points at a file (search, “Zeigen”)",
    render: app(`${ROOM}?source=f12`),
  },
  ...DEVICE_STATES,
  ...FILE_STATES,
  ...ORIGINALS_STATES,
  ...CHOSEN_STATES,
  {
    id: "material-empty",
    group: "rooms/material",
    title: "Material: nothing collected yet",
    render: app(ROOM, { getSession: async () => NO_FILES }),
  },
  {
    id: "material-collecting-search",
    group: "rooms/material",
    title: "Material: collecting into an empty session, still searching for files",
    render: after([{ click: COLLECT_SELECTOR }], app(ROOM, { getSession: async () => NO_FILES, ...collecting(null) })),
  },
  {
    id: "material-collecting",
    group: "rooms/material",
    title: "Material: collecting, three of five files read (with the card in the bar)",
    render: after([{ click: COLLECT_MORE_SELECTOR }], app(ROOM, collecting(READING))),
  },
  {
    id: "material-collected",
    group: "rooms/material",
    title: "Material: collected, two files unreadable and one without a time of day",
    render: after([{ click: COLLECT_MORE_SELECTOR }], app(ROOM, collected(WITH_REMARKS))),
  },
  {
    id: "material-collected-days",
    group: "rooms/material",
    title: "Material: collected, three of the new files are from the day after the session",
    render: after([{ click: COLLECT_SELECTOR }], app(ROOM, collected(WITH_OTHER_DAY))),
  },
  {
    id: "material-cancelled",
    group: "rooms/material",
    title: "Material: collecting cancelled",
    render: after([{ click: COLLECT_MORE_SELECTOR }], app(ROOM, collected({ cancelled: { read: 3, total: 5 } }))),
  },
];
